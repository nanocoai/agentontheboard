class_name PadelView
extends Control
## The padel arena in 3D, drawn from a PadelSim each frame: an office padel court (blue turf, white lines, the net,
## back glass, a mesh side wall and a low glass rail in front), on a wooden floor under string lights, with a crowd
## on both sides, a coffee machine, a water cooler, plants and the commentary desk (the reference game's room).
## The two players are the office's own characters, in what they wear, with their rackets; the ball has its shadow
## and its trail (flames when it is on fire), and where it comes down the court has a mark for who plays (PadelMark).
## Its own 3D world in a viewport the size of the window.
##
## Court units → metres: x along the court (KX), y across it (KZ), z up (KY). The camera stands on the near side,
## so the court runs left to right on the screen, as in the reference game.

const KX := 0.016
const KZ := 0.0206
const KY := 0.0157
const NX := PadelSim.NX
const MIDY := PadelSim.MIDY
const HALF_X := (PadelSim.CX1 - PadelSim.CX0) * 0.5 * KX     ## 5.92 m
const HALF_Z := (PadelSim.CY1 - PadelSim.CY0) * 0.5 * KZ     ## 2.97 m
const GLASS_H := 2.6
const BALL_R := 0.095
const VFOV := 30.0
## The camera stands as far back as the court and 1.05 m on each side need across the screen's width (_frame_camera),
## at least CAM_NEAR (a phone held sideways). A screen on which that is further than CAM_NARROW (an upright phone: 56
## to 58 m) is narrow: there the camera stands still but for a smash's shake (_camera), as coming closer at a match
## point or following the ball would cut a player near a back wall off at a side, and the room's wall and floor go on
## for it (_build_room). Never further than CAM_FAR (a window narrower than any phone; the far plane is at 120 m).
const CAM_NEAR := 13.0
const CAM_NARROW := 30.0
const CAM_FAR := 100.0
const RACKET_SIZE := 1.3                 ## the racket in hand, times its real length: big enough to read at play distance
## An athlete's racket in a stroke (_hold_racket): held as in the club, its head dropped this far in the hand, in the
## plane of its face (radians). The clips keep the club's racket clear of the head and what is worn on it; the game's
## is RACKET_SIZE times as long, and this keeps it clear too (test_padel_game_strokes).
const STROKE_DROP := PI / 9.0            ## 20 degrees
## The game's smash (_stroke) is paced as if it met the ball this far into its clip, not at the clip's own contact
## (Athletes.PADEL_STROKES: 0.38 s). The frame nearest a hit draws its stroke's clip a step behind (the clip starts at
## the tree's next step), and a smash's racket comes from behind the head to in front of it just before its contact:
## paced to its own contact, at the hit the racket was still beside the ear (0.07 m in front of the player) while the
## sim held the ball, and came forward after it was gone. Paced to 0.5 s, it is half a metre in front. Its act still
## lasts as long as at the club's pace (its clip does not loop: it holds its finish), so what comes after it comes when
## it did: with the act ended by its quicker clip, the racket on its way back met a grumble's raised knee.
const GAME_SMASH_LEAD := 0.5
## A stroke starts ahead of its hit when the match says the hit comes within this many of its steps (PadelSim.next_hit),
## paced so that its clip meets the ball as the ball leaves (_stroke). Started at the hit, its clip met the ball the
## pong's lead later (0.12 s, 7.2 steps), the ball by then 1.3 to 1.7 m gone; 7 steps ahead it plays at about that pace.
const FORESEE := 7
## A hit foreseen fewer steps ahead than this (after a frame of several steps) gets its stroke at the hit, as one not
## foreseen: paced to meet it, the stroke would swing at more than 1.8 times its pace.
const FORESEE_MIN := 4
## A hit up to this many steps after the one foreseen keeps the stroke started for it (a person's keys changed on the
## way to the ball); a later one, or a smash's or a power shot's (their hold keeps the ball), gets its own at the hit.
const HIT_SLACK := 3
## A person's player, and a live guest's on the host, is looked at again each step while its early stroke runs toward its
## contact (_look_again): the look takes their keys, touch or run to stay as they are, so the hit it foresees moves when
## they change (on the host a guest's player also runs to where the guest's own screen has it: PadelLive). The stroke is
## paced again to meet the ball at the hit foreseen now: at least this share of its pace at the hit (x), at most this (y,
## FORESEE_MIN's). The computer's hits come as foreseen (the look copies its dice): its players are looked at once.
const REPACE := Vector2(0.6, 1.8)
## A smash pressed after the look (a person's, or a live guest's) cuts the stroke started ahead of the hit, with the racket
## about where that stroke meets the ball: in front of the player or beside them. A smash's clip starts in front, goes up on
## the racket's side and behind the head, then over it to the ball. So by the stroke cut: the smash goes on from this far
## into its clip (x, s: past the part in front, which that stroke already has) and fades in over this long (y, s): over
## before its racket goes behind the head, where a longer fade drew it through the headphones. It meets the ball as the
## match lets it go (its hold: 6 steps, a power shot's 7), so it swings slower than one started at the hit (GAME_SMASH_LEAD).
## At the hit's pace, from its clip's start, the racket flicked from a drive up behind the head in two frames.
const SMASH_CUT := {"forehand": Vector2(0.1, 0.03), "backhand": Vector2(0.0, 0.06), "volley": Vector2(0.1, 0.045)}
## The ball is drawn at the racket around a hit (the view only: the match's ball is where the sim has it, so the same seed
## plays the same match). The clips meet the ball beside the hip and the match hits it in front of the player, 0.6 to 1.1
## m apart: drawn where the match has it, the ball left from empty air beside the player. While a stroke started ahead of
## its hit runs, the drawn ball's path bends toward where its racket head will be at the clip's contact (_reach), and it
## comes in at its own speed; the frame that draws the clip nearest its contact draws the ball's centre at the racket head
## as drawn (_posed). While the match holds the ball (a smash's or a power shot's hold) it goes from where it was drawn to
## the racket head by the clip's contact and flies on from there at the speed the hit gives it. Once the match lets it
## go it goes back to its own path over BALL_LET_GO of the match's time (the offset eases out). A stroke started at its
## hit with no hold (a drive not foreseen) meets the ball after it has gone: that ball stays on its path. The hit's
## sparks come from the racket head.
const BALL_LET_GO := 0.3
## How quickly a player turns to face the way they play (a share of the rest each second: _sync_player)
const TURN_TO_BALL := 10.0
## The most a step of the drawn ball in a pull is longer than the ball's own at its speed then (m a step of the match):
## a ball it would have to throw farther (a hit foreseen wrong for a person, or a live guest's player far from where the
## look had them) passes the racket by
const BALL_PULL := 0.25
## A spark or a ring of a step this near the ball is the ball's (a hit's: PadelSim._try_hits, _hit; the side glass'):
## drawn where the ball is drawn, a hit's where its racket meets the ball
const SPARK_NEAR := 1.2
## Where the racket head is at a stroke's contact in the player's own frame (m: to their left, up, forward) as the game
## holds its racket (RACKET_SIZE, STROKE_DROP), an athlete's (the club's robot), from the contacts of a demo game: where
## the drawn ball goes before a player's first contact of that stroke (_reach). Each contact then teaches the player's own.
const GAME_REACH := {"forehand": Vector3(-0.60, 0.71, 0.24), "backhand": Vector3(0.48, 0.14, -0.08),
	"volley": Vector3(-0.41, 0.71, 0.50), "smash": Vector3(-0.53, 1.08, 0.23)}
## In a backhand, a volley and a smash, the held racket's face turns toward the camera (_turn_racket) by at most this
## much (radians): held as the stroke holds it, its face is often edge-on to the camera, a thin line. A backhand's swing
## passes close in front of the body: in frames of uneven length (8 to 50 ms), turned 15 to 20 degrees its rim came
## within a centimetre of it, 25 through it. Not in a forehand: turned all through the stroke its rim went through the
## body, and turned only near the hit (TURN_IN) it came within 3 cm.
const STROKE_TURNS := {"backhand": PI / 18.0, "volley": PI / 7.2, "smash": PI / 7.2}   ## 10, 25, 25 degrees
## The turn is in full this far into its stroke's clip (the clip's own time over its pace; for a stroke started ahead of
## its hit, over the pace it would play at started at the hit: _stroke) and comes in over the TURN_IN before: after the
## wind-up, where turned the rim came within a centimetre of the body and the headphones. The stroke's clip meets the
## ball the pong's lead after the stroke starts (_stroke; started ahead of its hit, as the ball leaves; a smash's a
## little sooner: GAME_SMASH_LEAD). The clip starts at the tree's next step, so at 60 frames a second the frame 0.12 s
## into the act draws the clip 0.1 s in. On the clip's clock, not the act's: after a long first frame the act's runs
## ahead, and the turn came in on the swing before the hit.
const TURN_AT := 0.1
const TURN_IN := 0.05
## The face side the turn shows (of its two, the nearer) is kept until the face is this share of the stroke's turn past
## edge-on, so it does not swap back and forth there; turned in full, it still shows at least as much face as no turn
## (under half).
const TURN_KEEP := 0.4
## The turn changes by at most this much a second (radians: 750 degrees, 12.5 a frame at 60 frames a second), so where
## the face passes edge-on it rolls over to its other side in 0.07 s (a backhand's in 0.03 s), not in one frame (a 25
## degree turn swapped sides in one: 50 degrees in the hand). The same in time at any frame rate: at 30 frames a second
## a backhand's 20 degree swap still fits in one frame. While it rolls over the face shows less than a swap in one frame
## would: at 60 frames a second the face at the hit shows about as much as with no limit (at 8 degrees a frame a smash's
## showed less), but at 120 a frame often falls as the face passes edge-on at the hit, and there it is thinner: a smash's
## and a volley's show less of it on average (about 0.45 of the face against 0.54 with no limit), and a backhand's hit
## comes while its face rolls over (turned about 4 degrees, not 10): about half of them a little thinner than with no
## turn, as much on average.
const TURN_RATE := 750.0 * PI / 180.0
const BULBS := ["#ffd66b", "#f4b9a0", "#a9cde6", "#9cc39a"]
const PackIndex := preload("res://app/office/pack_index.gd")
const Marina := preload("res://app/worlds/padel/marina.gd")

var vp: SubViewport
var cam: Camera3D
var world: Node3D
var crowd: PadelCrowd
var particles: PadelParticles
var players: Array[Dictionary] = []     ## per sim player: {rig, tilt, char, racket, fallback, swing, mood, kind}
var club_light: EveningCycle   ## the waterfront follows the light of the club the match opened from
var marina := false
var _tex: TextureRect
var _env: Environment
var _ball: MeshInstance3D
var _ball_mat: StandardMaterial3D
var _ball_glow: MeshInstance3D
var _shadow: MeshInstance3D
var _marks: Array[PadelMark] = []
var _trail: MultiMesh
var _trail_pts: Array[Vector3] = []
var _trail_fire: Array[bool] = []
var _mug: Node3D
var _glass_mats: Array[StandardMaterial3D] = []
var _bulbs: Array[MeshInstance3D] = []
var _cam_base := Transform3D.IDENTITY
var _cam_dist := 16.0
var _narrow := false   ## the screen is narrow (CAM_NARROW: an upright phone): the camera stands still
var _t := 0.0
var _end_t := -1.0
var _zoom := 0.0
var _last_state := ""
var _ball_sim := Vector3.ZERO     ## the match's ball (its centre) in this frame
var _ball_off := Vector3.ZERO     ## the drawn ball's offset from the match's as it left a racket (BALL_LET_GO)
var _ball_off_t := BALL_LET_GO    ## the match's seconds since then (BALL_LET_GO and more: no offset)
var _ball_met := -1               ## the player whose stroke's clip meets the ball in this frame (_posed)
var _ball_free := true            ## the match lets the ball fly in this frame (it holds it for a smash, a power shot)
var _sim_t := 0.0                 ## the match's time (PadelSim.t) at the last frame
var _fx_wait: Array[Array] = []   ## the steps' sparks and rings since the last frame (play_fx), drawn with the ball


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	vp = SubViewport.new()
	vp.own_world_3d = true
	vp.handle_input_locally = false
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var root := get_tree().root
	Quality.apply_viewport(vp)   # anti-aliasing and 3D resolution of this graphics level
	vp.msaa_3d = root.msaa_3d
	if Bench.args.has("scale") or Bench.args.has("upscale"):
		vp.scaling_3d_mode = root.scaling_3d_mode
		vp.scaling_3d_scale = root.scaling_3d_scale
	vp.mesh_lod_threshold = root.mesh_lod_threshold
	vp.use_debanding = true
	vp.positional_shadow_atlas_size = 2048
	add_child(vp)
	_tex = TextureRect.new()
	_tex.texture = vp.get_texture()
	_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_tex.stretch_mode = TextureRect.STRETCH_SCALE
	_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_tex)
	world = Node3D.new()
	world.name = "Arena"
	vp.add_child(world)
	var venue := Marina.match_scene()
	marina = venue != null
	_build_environment()
	if marina:
		world.add_child(venue)
		var sea := Marina.new()
		world.add_child(sea)
		sea.install(venue.get_node("Harbour") as Node3D, club_light)
	else:
		_build_room()
	_build_court()
	_build_ball()
	for i in 2:   # always there (the shader catalogue sees them), and drawn where a game asks: show_marks
		_marks.append(PadelMark.new(i))
		world.add_child(_marks[i])
	particles = PadelParticles.new()
	particles.kx = KX
	particles.ky = KY
	particles.kz = KZ
	world.add_child(particles)
	crowd = PadelCrowd.new()
	world.add_child(crowd)
	# the near row sits low, close to the camera: heads and signs at the bottom of the picture, the court clear
	crowd.build(-HALF_Z - 1.15, HALF_Z + 2.9, func(x: float) -> float: return (x - NX) * KX,
		Marina.fans() if marina else {})
	cam = Camera3D.new()
	cam.fov = VFOV
	cam.near = 0.1
	cam.far = 120.0
	world.add_child(cam)
	cam.current = true
	_resize()
	get_viewport().size_changed.connect(_resize)
	Quality.changed.connect(_on_quality)


## The viewport draws as many pixels as the window has (not the canvas units), so the arena is as sharp as the
## office.
func _resize() -> void:
	var px := Vector2i(get_viewport().get_visible_rect().size * get_viewport().get_final_transform().get_scale())
	if px.x < 8 or px.y < 8:
		px = Vector2i(maxi(8, int(size.x)), maxi(8, int(size.y)))
	vp.size = px
	_frame_camera()


func _frame_camera() -> void:
	var aspect := float(vp.size.x) / maxf(1.0, float(vp.size.y))
	var half_w := HALF_X + 1.05
	var tan_h := tan(deg_to_rad(VFOV) * 0.5) * aspect
	_narrow = half_w / tan_h > CAM_NARROW
	_cam_dist = clampf(half_w / tan_h, CAM_NEAR, CAM_FAR)
	var elev := deg_to_rad(27.0)
	var target := Vector3(0.0, 0.55, 0.55)
	if marina and not _narrow:
		# Include the strip of water behind the bleachers. Keep the near corners in view as the ball moves.
		_cam_dist += 2.25
		elev = deg_to_rad(26.0)
		target = Vector3(0, 1.26, 0.15)
	var pos := target + Vector3(0.0, sin(elev), cos(elev)) * _cam_dist
	_cam_base = Transform3D(Basis.looking_at(target - pos, Vector3.UP), pos)
	cam.transform = _cam_base
	_fit_marks()


static func at(x: float, y: float, z := 0.0) -> Vector3:
	return Vector3((x - NX) * KX, z * KY, (y - MIDY) * KZ)


# --- building the room ---------------------------------------------------------------------------------------------

func _on_quality(_level: String) -> void:
	Quality.apply_viewport(vp)
	Quality.apply_env(_env)
	_fit_marks()


func _build_environment() -> void:
	_env = Environment.new()
	_env.background_mode = Environment.BG_COLOR
	_env.background_color = Color("21180f")
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.ambient_light_color = Color("ffe6cc")
	_env.ambient_light_energy = 0.5
	_env.tonemap_mode = Environment.TONE_MAPPER_AGX
	_env.tonemap_exposure = 1.05
	_env.glow_enabled = true
	_env.glow_intensity = 0.7
	_env.glow_strength = 1.0
	_env.glow_bloom = 0.03
	_env.glow_hdr_threshold = 1.1
	_env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN
	_env.ssao_enabled = true
	_env.ssao_radius = 0.9
	_env.ssao_intensity = 1.5
	_env.ssil_enabled = true
	_env.ssil_radius = 4.0
	_env.ssil_intensity = 0.6
	_env.ssr_enabled = true
	_env.ssr_max_steps = 40
	_env.ssr_fade_in = 0.2
	_env.ssr_fade_out = 2.5
	_env.volumetric_fog_enabled = true
	_env.volumetric_fog_density = 0.008
	_env.volumetric_fog_albedo = Color("ffe9cf")
	_env.volumetric_fog_length = 40.0
	_env.adjustment_enabled = true
	_env.adjustment_saturation = 1.08
	_env.adjustment_contrast = 1.04
	Quality.apply_env(_env)   # the effects this graphics level draws
	var we := WorldEnvironment.new()
	we.environment = _env
	world.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.name = "Key"
	sun.rotation_degrees = Vector3(-62.0, 22.0, 0.0)
	sun.light_color = Color("fff1de")
	sun.light_energy = 1.25
	sun.shadow_enabled = true
	sun.shadow_blur = 1.2
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 40.0
	sun.light_volumetric_fog_energy = 0.0
	world.add_child(sun)
	if marina:
		Marina.match_light(_env, sun, club_light.m if club_light != null else 0.0)
		return
	# ceiling lamps over the court: soft pools of light and a little haze in the beams
	for i in 3:
		var s := SpotLight3D.new()
		s.position = Vector3(-4.2 + 4.2 * i, 7.5, 0.2)
		s.rotation_degrees = Vector3(-90, 0, 0)
		s.light_color = Color("ffe7c2")
		s.light_energy = 9.0
		s.spot_range = 13.0
		s.spot_angle = 34.0
		s.spot_attenuation = 0.6
		s.light_volumetric_fog_energy = 0.55
		s.shadow_enabled = false
		world.add_child(s)
		var lamp := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = 0.42
		cy.bottom_radius = 0.6
		cy.height = 0.28
		lamp.mesh = cy
		var lm := StandardMaterial3D.new()
		lm.albedo_color = Color("2b2f38")
		lm.metallic = 0.6
		lm.roughness = 0.35
		lamp.material_override = lm
		lamp.position = s.position + Vector3(0, 0.1, 0)
		world.add_child(lamp)
		var glow := MeshInstance3D.new()
		var cd := CylinderMesh.new()
		cd.top_radius = 0.55
		cd.bottom_radius = 0.55
		cd.height = 0.02
		glow.mesh = cd
		var gm := StandardMaterial3D.new()
		gm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		gm.albedo_color = Color(4.0, 3.6, 3.0)
		glow.material_override = gm
		glow.position = s.position + Vector3(0, -0.05, 0)
		glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		world.add_child(glow)


func _mat(path: String, fallback: Color, uv := Vector3.ONE, tint := Color.WHITE) -> BaseMaterial3D:
	var m: BaseMaterial3D = null
	if ResourceLoader.exists(path):
		var src := load(path) as BaseMaterial3D
		if src != null:
			m = src.duplicate() as BaseMaterial3D
			m.uv1_scale = uv
			m.albedo_color = tint
	if m == null:
		var s := StandardMaterial3D.new()
		s.albedo_color = fallback
		s.roughness = 0.8
		m = s
	return m


func _box(size: Vector3, pos: Vector3, m: Material, shadows := true, parent: Node3D = null) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	mi.mesh = b
	mi.material_override = m
	mi.position = pos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	(parent if parent != null else world).add_child(mi)
	return mi


func _solid(c: Color, rough := 0.7, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	return m


func _build_room() -> void:
	# the wooden floor of the office, and its back wall with stripes and a skirting. A narrow screen's camera stands far
	# back (CAM_NARROW) and sees the floor out to 26 m and the wall up to 17 m: the floor goes on in front of the court,
	# and the wall up, in copies that carry its texture on without a seam (a box's face holds whole repeats of it)
	var floor_m := _mat("res://packs/default/materials/oak_veneer_01.tres", Color("c89464"), Vector3(12, 8, 1), Color("ffe2c2"))
	floor_m.roughness = 0.55
	for i in 2:
		_box(Vector3(44, 0.1, 30), Vector3(0, -0.05, 30.0 * i), floor_m, false)
	var wall_m := _mat("res://packs/default/materials/painted_plaster_wall.tres", Color("f1dfc2"), Vector3(8, 2, 1), Color("f6e3c6"))
	for i in 3:
		_box(Vector3(44, 7.5, 0.3), Vector3(0, 3.75 + 7.5 * i, -HALF_Z - 3.3), wall_m, false)
	var stripe := _solid(Color(0.78, 0.58, 0.39, 1.0), 0.9)
	stripe.albedo_color = Color("e9d2b0")
	for i in 22:
		_box(Vector3(0.95, 22.4, 0.02), Vector3(-21.0 + 2.0 * i, 11.25, -HALF_Z - 3.14), stripe, false)
	_box(Vector3(44, 0.32, 0.1), Vector3(0, 0.16, -HALF_Z - 3.1), _solid(Color("a9764b"), 0.6), false)
	# the riser the far crowd stands on
	var riser := _solid(Color("8f623d"), 0.7)
	_box(Vector3(16.5, 0.55, 1.1), Vector3(0, 0.275, -HALF_Z - 1.15), riser)
	_box(Vector3(16.5, 1.1, 1.1), Vector3(0, 0.55, -HALF_Z - 2.2), riser)
	# string lights along the back wall: 24 bulbs on a sagging wire
	var wire_pts := PackedVector3Array()
	for i in 24:
		var x := -11.0 + 22.0 * i / 23.0
		var y := 4.6 - sin(float(i) * PI / 23.0) * 0.35
		var p := Vector3(x, y, -HALF_Z - 2.95)
		wire_pts.append(p)
		var b := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.075
		sp.height = 0.17
		sp.radial_segments = 10
		sp.rings = 6
		b.mesh = sp
		var bm := StandardMaterial3D.new()
		bm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		bm.albedo_color = Color(BULBS[i % 4]) * 3.0
		b.material_override = bm
		b.position = p + Vector3(0, -0.12, 0)
		b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		world.add_child(b)
		_bulbs.append(b)
	for i in wire_pts.size() - 1:
		var a := wire_pts[i]
		var c := wire_pts[i + 1]
		var seg := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = 0.01
		cy.bottom_radius = 0.01
		cy.height = a.distance_to(c)
		cy.radial_segments = 4
		cy.rings = 1
		seg.mesh = cy
		seg.material_override = _solid(Color("6b4f36"))
		seg.position = (a + c) * 0.5
		seg.basis = Basis(Quaternion(Vector3.UP, (c - a).normalized()))
		seg.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		world.add_child(seg)
	for i in 4:
		var o := OmniLight3D.new()
		o.position = Vector3(-8.0 + 5.33 * i, 4.1, -HALF_Z - 2.6)
		o.light_color = Color(BULBS[i % 4])
		o.light_energy = 0.9
		o.omni_range = 5.5
		o.light_volumetric_fog_energy = 0.0
		world.add_child(o)
	_props()


func _props() -> void:
	# coffee machine (left) and water cooler (right), beside the back glass
	var cm := Node3D.new()
	cm.position = Vector3(-HALF_X - 1.15, 0, -1.2)
	world.add_child(cm)
	_box(Vector3(0.62, 1.05, 0.5), Vector3(0, 0.525, 0), _solid(Color("8a3b2c"), 0.45, 0.2), true, cm)
	_box(Vector3(0.44, 0.2, 0.02), Vector3(0, 0.82, 0.26), _solid(Color("5e2a20"), 0.4), true, cm)
	var led := _box(Vector3(0.05, 0.05, 0.02), Vector3(0.14, 0.82, 0.275), _solid(Color(3.0, 2.4, 0.9)), false, cm)
	(led.material_override as StandardMaterial3D).shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_box(Vector3(0.3, 0.03, 0.12), Vector3(0, 0.33, 0.28), _solid(Color("3b2f26")), true, cm)
	var cup := MeshInstance3D.new()
	var cc := CylinderMesh.new()
	cc.top_radius = 0.06
	cc.bottom_radius = 0.05
	cc.height = 0.12
	cup.mesh = cc
	cup.material_override = _solid(Color("fffaf2"), 0.4)
	cup.position = Vector3(0, 0.41, 0.28)
	cm.add_child(cup)
	var wc := Node3D.new()
	wc.position = Vector3(HALF_X + 1.15, 0, -1.0)
	world.add_child(wc)
	_box(Vector3(0.48, 0.95, 0.48), Vector3(0, 0.475, 0), _solid(Color("e9e4dc"), 0.5), true, wc)
	var bottle := MeshInstance3D.new()
	var bc := CylinderMesh.new()
	bc.top_radius = 0.2
	bc.bottom_radius = 0.2
	bc.height = 0.55
	bottle.mesh = bc
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(0.5, 0.72, 0.88, 0.55)
	bmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bmat.roughness = 0.05
	bmat.metallic_specular = 0.8
	bottle.material_override = bmat
	bottle.position = Vector3(0, 1.25, 0)
	wc.add_child(bottle)
	_box(Vector3(0.05, 0.05, 0.05), Vector3(-0.08, 0.72, 0.25), _solid(Color("7fb6e0")), true, wc)
	_box(Vector3(0.05, 0.05, 0.05), Vector3(0.08, 0.72, 0.25), _solid(Color("e46f6f")), true, wc)
	# plants in the corners
	for spot: Array in [[-HALF_X - 1.0, 2.2, 1.1], [HALF_X + 1.0, 2.2, 1.1], [-HALF_X - 1.5, 3.6, 0.9], [HALF_X + 1.3, -2.6, 0.95]]:
		_plant(Vector3(float(spot[0]), 0, float(spot[1])), float(spot[2]))
	# the commentary desk, front right
	var desk := Node3D.new()
	desk.position = Vector3(HALF_X - 0.2, 0, HALF_Z + 2.7)
	world.add_child(desk)
	_box(Vector3(2.4, 0.9, 0.8), Vector3(0, 0.45, 0), _solid(Color("8f623d"), 0.55), true, desk)
	_box(Vector3(2.5, 0.06, 0.9), Vector3(0, 0.93, 0), _solid(Color("a9764b"), 0.5), true, desk)
	var l := Label3D.new()
	l.text = Hebrew.say("COMMENTARY")
	l.font = Ui.font(800)
	l.font_size = 96
	l.pixel_size = 0.0028
	l.modulate = Color("fff4d6")
	l.outline_size = 0
	l.position = Vector3(0, 0.5, 0.41)
	l.shaded = true
	desk.add_child(l)
	for m in 2:
		var mic := MeshInstance3D.new()
		var mc := CylinderMesh.new()
		mc.top_radius = 0.02
		mc.bottom_radius = 0.02
		mc.height = 0.3
		mic.mesh = mc
		mic.material_override = _solid(Color("23262c"), 0.4, 0.5)
		mic.position = Vector3(-0.5 + m, 1.1, -0.1)
		mic.rotation.x = -0.35
		desk.add_child(mic)


func _plant(pos: Vector3, s: float) -> void:
	var root := Node3D.new()
	root.position = pos
	root.scale = Vector3.ONE * s
	world.add_child(root)
	var pot := MeshInstance3D.new()
	var pc := CylinderMesh.new()
	pc.top_radius = 0.26
	pc.bottom_radius = 0.19
	pc.height = 0.42
	pot.mesh = pc
	pot.material_override = _solid(Color("c97b55"), 0.8)
	pot.position = Vector3(0, 0.21, 0)
	root.add_child(pot)
	var leaf := StandardMaterial3D.new()
	leaf.albedo_color = Color("6f9f6a")
	leaf.roughness = 0.7
	var cols := ["#7fae7a", "#8fbf86", "#6f9f6a", "#7fb57a", "#5f8f5a"]
	for i in 7:
		var lm := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.12
		sp.height = 0.24
		sp.radial_segments = 8
		sp.rings = 4
		lm.mesh = sp
		lm.material_override = _solid(Color(cols[i % 5]), 0.7)
		var a := TAU * i / 7.0
		lm.position = Vector3(cos(a) * 0.17, 0.62 + 0.12 * (i % 3), sin(a) * 0.17)
		lm.scale = Vector3(1.0, 2.6, 0.55)
		lm.rotation = Vector3(sin(a) * 0.55, -a, -cos(a) * 0.55)
		root.add_child(lm)


func _build_court() -> void:
	# apron and turf (the reference game's blues), with faint stripes
	_box(Vector3(HALF_X * 2 + 1.0, 0.04, HALF_Z * 2 + 0.7), Vector3(0, 0.02, 0), _solid(Color("3f6684"), 0.85), false)
	var turf := StandardMaterial3D.new()
	var noise := FastNoiseLite.new()
	noise.frequency = 0.5
	noise.fractal_octaves = 2
	var nt := NoiseTexture2D.new()
	nt.width = 512
	nt.height = 256
	nt.noise = noise
	nt.seamless = true
	nt.as_normal_map = true
	nt.bump_strength = 2.0
	turf.normal_enabled = true
	turf.normal_texture = nt
	turf.normal_scale = 0.35
	turf.uv1_scale = Vector3(6, 3, 1)
	var g := Gradient.new()
	g.set_color(0, Color("008cb1") if marina else Color("74a9d2"))
	g.set_color(1, Color("184a9b") if marina else Color("5f97c2"))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_from = Vector2(0, 0)
	gt.fill_to = Vector2(0, 1)
	gt.width = 4
	gt.height = 64
	turf.albedo_texture = gt
	turf.uv1_scale = Vector3(1, 1, 1)
	turf.roughness = 0.92
	turf.albedo_color = Color(0.92, 0.96, 1.0)
	var court := _box(Vector3(HALF_X * 2, 0.02, HALF_Z * 2), Vector3(0, 0.05, 0), turf, false)
	court.name = "Turf"
	var stripe_m := StandardMaterial3D.new()
	stripe_m.albedo_color = Color(1, 1, 1, 0.045)
	stripe_m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	stripe_m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var n := int(HALF_X * 2 / 0.6)
	for i in n:
		if i % 2 == 0:
			_box(Vector3(0.6, 0.002, HALF_Z * 2), Vector3(-HALF_X + 0.3 + 0.6 * i, 0.061, 0), stripe_m, false)
	# lines: service lines, the centre service line, a border
	var line_m := StandardMaterial3D.new()
	line_m.albedo_color = Color(1.4, 1.4, 1.4)
	line_m.roughness = 0.6
	var sl := 370.0 * 0.695 * KX
	for sx: float in [-sl, sl]:
		_box(Vector3(0.05, 0.004, HALF_Z * 2), Vector3(sx, 0.062, 0), line_m, false)
	_box(Vector3(sl * 2, 0.004, 0.05), Vector3(0, 0.062, 0), line_m, false)
	for zz: float in [-HALF_Z + 0.025, HALF_Z - 0.025]:
		_box(Vector3(HALF_X * 2, 0.004, 0.05), Vector3(0, 0.062, zz), line_m, false)
	for xx: float in [-HALF_X + 0.025, HALF_X - 0.025]:
		_box(Vector3(0.05, 0.004, HALF_Z * 2), Vector3(xx, 0.062, 0), line_m, false)
	# the faint words on the turf (a club's own: WorldWords.PADEL_TURF)
	var says: Array = WorldWords.PADEL_TURF if WorldWords.is_club() else ["AGENT", "OFFICE", "PADEL", "OPEN"]
	if marina:
		says = ["MARINA", "CLUB", "PADEL", "OPEN"]
	for w: Array in [[says[0], -1, -0.3], [says[1], -1, 0.3], [says[2], 1, -0.3], [says[3], 1, 0.3]]:
		var l := Label3D.new()
		l.text = Hebrew.say(String(w[0]))
		l.font = Ui.font(900)
		l.font_size = 160
		l.pixel_size = 0.0034
		l.modulate = Color(1, 1, 1, 0.16)
		l.outline_size = 0
		l.rotation = Vector3(-PI / 2.0, 0, 0)
		l.position = Vector3(float(w[1]) * (HALF_X - 0.95), 0.064, float(w[2]) * 1.15)
		l.shaded = false
		l.double_sided = false
		l.no_depth_test = false
		world.add_child(l)
	_build_net()
	_build_walls()


func _build_net() -> void:
	var h := PadelSim.NET_H * KY
	var post_m := _solid(Color("34495a"), 0.4, 0.6)
	for zz: float in [-HALF_Z - 0.06, HALF_Z + 0.06]:
		var post := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = 0.035
		cy.bottom_radius = 0.035
		cy.height = h + 0.1
		post.mesh = cy
		post.material_override = post_m
		post.position = Vector3(0, (h + 0.1) * 0.5, zz)
		world.add_child(post)
	var net := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(HALF_Z * 2 + 0.1, h)
	net.mesh = q
	net.rotation.y = PI / 2.0
	net.position = Vector3(0, h * 0.5 + 0.03, 0)
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode cull_disabled;
void fragment() {
	vec2 g = fract(UV * vec2(120.0, 9.0));
	float l = step(0.86, g.x) + step(0.82, g.y);
	if (l < 0.5) { discard; }
	ALBEDO = vec3(0.12, 0.14, 0.17);
	ROUGHNESS = 0.8;
}
"""
	sm.shader = sh
	net.material_override = sm
	net.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	world.add_child(net)
	_box(Vector3(0.025, 0.035, HALF_Z * 2 + 0.1), Vector3(0, h + 0.03, 0), _solid(Color(1.3, 1.3, 1.3), 0.5), true)
	_box(Vector3(0.02, h, HALF_Z * 2 + 0.1), Vector3(0, h * 0.5 + 0.03, 0), _solid(Color("34495a"), 0.6), false).transparency = 0.6


func _glass_mat() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.4, 0.87, 0.94, 0.13) if marina else Color(0.8, 0.92, 0.97, 0.16)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = 0.04
	m.metallic = 0.1
	m.metallic_specular = 1.0
	m.rim_enabled = true
	m.rim = 0.4
	m.rim_tint = 0.2
	m.emission_enabled = true
	m.emission = Color(0.8, 0.95, 1.0)
	m.emission_energy_multiplier = 0.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m


func _build_walls() -> void:
	var frame := _solid(Color("194757") if marina else Color("2f3e4a"), 0.35, 0.6)
	# the back glass at both ends (it lights up where the ball hits it)
	for side: float in [-1.0, 1.0]:
		var gm := _glass_mat()
		_glass_mats.append(gm)
		var x := side * (HALF_X + 0.05)
		var gl := _box(Vector3(0.03, GLASS_H, HALF_Z * 2 + 0.1), Vector3(x, GLASS_H * 0.5 + 0.04, 0), gm, false)
		gl.name = "Glass%d" % (0 if side < 0 else 1)
		for k in 4:
			var zz := -HALF_Z - 0.05 + (HALF_Z * 2 + 0.1) * k / 3.0
			_box(Vector3(0.07, GLASS_H + 0.05, 0.07), Vector3(x, (GLASS_H + 0.05) * 0.5, zz), frame)
		_box(Vector3(0.08, 0.06, HALF_Z * 2 + 0.16), Vector3(x, GLASS_H + 0.06, 0), frame)
	# the far side: glass near the ends, mesh in the middle
	var zf := -HALF_Z - 0.06
	var mesh_m := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode cull_disabled;
uniform vec2 cells = vec2(40.0, 10.0);
void fragment() {
	vec2 u = UV * cells;
	vec2 d = vec2(fract(u.x + u.y), fract(u.x - u.y));
	float l = step(0.9, d.x) + step(0.9, d.y);
	if (l < 0.5) { discard; }
	ALBEDO = vec3(0.1, 0.11, 0.14);
	METALLIC = 0.4;
	ROUGHNESS = 0.6;
}
"""
	mesh_m.shader = sh
	var glass_len := 1.9
	for side: float in [-1.0, 1.0]:
		var gm := _glass_mat()
		_box(Vector3(glass_len, GLASS_H, 0.03), Vector3(side * (HALF_X - glass_len * 0.5), GLASS_H * 0.5 + 0.04, zf), gm, false)
	var mesh_w := HALF_X * 2 - glass_len * 2
	var mw := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(mesh_w, GLASS_H)
	mw.mesh = q
	mw.position = Vector3(0, GLASS_H * 0.5 + 0.04, zf)
	(mesh_m as ShaderMaterial).set_shader_parameter("cells", Vector2(mesh_w / 0.16, GLASS_H / 0.16))
	mw.material_override = mesh_m
	world.add_child(mw)
	var posts := 9
	for k in posts:
		var xx := -HALF_X + HALF_X * 2 * k / float(posts - 1)
		_box(Vector3(0.07, GLASS_H + 0.05, 0.07), Vector3(xx, (GLASS_H + 0.05) * 0.5, zf), frame)
	_box(Vector3(HALF_X * 2 + 0.16, 0.06, 0.08), Vector3(0, GLASS_H + 0.06, zf), frame)
	# the near side: a low glass rail, so the court stays in view
	var zn := HALF_Z + 0.06
	_box(Vector3(HALF_X * 2 + 0.1, 0.5, 0.03), Vector3(0, 0.29, zn), _glass_mat(), false)
	_box(Vector3(HALF_X * 2 + 0.16, 0.05, 0.06), Vector3(0, 0.56, zn), frame)
	for k in posts:
		var xx := -HALF_X + HALF_X * 2 * k / float(posts - 1)
		_box(Vector3(0.06, 0.58, 0.06), Vector3(xx, 0.29, zn), frame)


func _build_ball() -> void:
	_ball = MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = BALL_R
	sp.height = BALL_R * 2.0
	sp.radial_segments = 20
	sp.rings = 10
	_ball.mesh = sp
	_ball_mat = StandardMaterial3D.new()
	_ball_mat.albedo_color = Color("e8f04a")
	_ball_mat.roughness = 0.75
	_ball_mat.emission_enabled = true
	_ball_mat.emission = Color("9fbf10")
	_ball_mat.emission_energy_multiplier = 0.55
	if marina:
		# A lob crosses white sails and the crowd. Give the ball a fine ink edge on those backgrounds.
		var edge := StandardMaterial3D.new()
		edge.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		edge.cull_mode = BaseMaterial3D.CULL_FRONT
		edge.albedo_color = Color("10314b")
		edge.grow = true
		edge.grow_amount = 0.013
		_ball_mat.next_pass = edge
	_ball.material_override = _ball_mat
	_ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	world.add_child(_ball)
	_ball_glow = MeshInstance3D.new()
	var gs := SphereMesh.new()
	gs.radius = BALL_R * 3.2
	gs.height = BALL_R * 6.4
	gs.radial_segments = 16
	gs.rings = 8
	_ball_glow.mesh = gs
	var gm := StandardMaterial3D.new()
	gm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	gm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	gm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	gm.albedo_color = Color(1.0, 0.55, 0.15, 0.35)
	_ball_glow.material_override = gm
	_ball_glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ball_glow.visible = false
	_ball.add_child(_ball_glow)
	# the ball's shadow straight under it (it shows where the ball will land)
	_shadow = MeshInstance3D.new()
	var pq := PlaneMesh.new()
	pq.size = Vector2(0.36, 0.36)
	_shadow.mesh = pq
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var g := Gradient.new()
	g.set_color(0, Color(0.06, 0.12, 0.2, 0.55))
	g.set_color(1, Color(0.06, 0.12, 0.2, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(1.0, 0.5)
	gt.width = 64
	gt.height = 64
	sm.albedo_texture = gt
	_shadow.material_override = sm
	_shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	world.add_child(_shadow)
	# the trail: the ball's last 9 places, smaller and fainter behind it
	_trail = MultiMesh.new()
	_trail.transform_format = MultiMesh.TRANSFORM_3D
	_trail.use_colors = true
	var ts := SphereMesh.new()
	ts.radius = BALL_R
	ts.height = BALL_R * 2.0
	ts.radial_segments = 10
	ts.rings = 5
	_trail.mesh = ts
	_trail.instance_count = 9
	_trail.visible_instance_count = 0
	var tmi := MultiMeshInstance3D.new()
	tmi.multimesh = _trail
	var tm := StandardMaterial3D.new()
	tm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	tm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	tm.vertex_color_use_as_albedo = true
	tm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	tmi.material_override = tm
	tmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	world.add_child(tmi)
	# the mystery coffee mug
	_mug = Node3D.new()
	var mug := MeshInstance3D.new()
	var mc := CylinderMesh.new()
	mc.top_radius = 0.13
	mc.bottom_radius = 0.11
	mc.height = 0.24
	mug.mesh = mc
	mug.material_override = _solid(Color("fffaf2"), 0.35)
	mug.position.y = 0.12
	_mug.add_child(mug)
	var coffee := MeshInstance3D.new()
	var cd := CylinderMesh.new()
	cd.top_radius = 0.115
	cd.bottom_radius = 0.115
	cd.height = 0.01
	coffee.mesh = cd
	coffee.material_override = _solid(Color("5b3620"), 0.2)
	coffee.position.y = 0.235
	_mug.add_child(coffee)
	var handle := MeshInstance3D.new()
	var tr := TorusMesh.new()
	tr.inner_radius = 0.045
	tr.outer_radius = 0.07
	handle.mesh = tr
	handle.material_override = mug.material_override
	handle.rotation.x = PI / 2.0
	handle.position = Vector3(0.14, 0.12, 0)
	_mug.add_child(handle)
	var q := Label3D.new()
	q.text = "?"
	q.font = Ui.font(900)
	q.font_size = 96
	q.pixel_size = 0.003
	q.modulate = Color("c9643a")
	q.outline_size = 12
	q.outline_modulate = Color("fffaf2")
	q.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	q.position = Vector3(0, 0.48, 0)
	_mug.add_child(q)
	_mug.visible = false
	world.add_child(_mug)


# --- the players -----------------------------------------------------------------------------------------------------

## The players of a match: the office's own characters for these people (as the office shows them), else the
## cast their avatar names, else a stand-in. Their rackets are their gear's colours.
func setup_players(sim: PadelSim, office: Node = null) -> void:
	for p: Dictionary in players:
		(p.rig as Node3D).queue_free()
	players.clear()
	for sp: PadelSim.Player in sim.players:
		var rig := Node3D.new()
		rig.name = "Player%d" % (0 if sp.side < 0 else 1)
		world.add_child(rig)
		var tilt := Node3D.new()
		rig.add_child(tilt)
		var c := make_character(String(sp.agent.get("id", "")), office, tilt)
		var d := {"rig": rig, "tilt": tilt, "char": c, "racket": null, "swing": 0.0, "mood": "", "move": "",
			"steam_t": 0.0, "side": sp.side, "pos": at(sp.x, sp.y), "i": players.size()}
		if c != null:
			c.position = Vector3.ZERO
			c.rotation = Vector3.ZERO
			c.set_base("idle")
			_dress(c, String(sp.agent.get("id", "")))
		else:
			d["fallback"] = _fallback_body(Color(String(sp.agent.get("colour", "#4a6cff"))), tilt)
		var g := sp.gear
		var rk := PadelRacket.make(g.get("face", Color("8a6a4a")), g.get("rim", Color("e8d6bd")), float(g.get("reach", 0.0)) >= 5.0,
			String(g.get("item", "")))
		d["in_hand"] = _hold(rk, c, tilt)
		d["racket"] = rk
		if bool(d["in_hand"]):
			c.skeleton.skeleton_updated.connect(_posed.bind(d))
		rig.position = d.pos
		players.append(d)
	_end_t = -1.0
	_let_go_from(Vector3.ZERO, Vector3.ZERO, BALL_LET_GO)
	_fx_wait.clear()
	crowd.set_names(sim.players[0].name, sim.players[1].name)


## Marks the court where the next ball comes down, for these players of the match (PadelGame.marks_for).
func show_marks(of: Array[int]) -> void:
	for m in _marks:
		m.on = of.has(m.player)
	_fit_marks()


## The mark of a player of the match.
func mark_of(i: int) -> PadelMark:
	return _marks[i]


## The marks' lines go by the picture's own pixels: fewer than the screen's where the graphics level draws fewer.
func _fit_marks() -> void:
	var tall := maxf(1.0, vp.size.y * vp.scaling_3d_scale)
	for m in _marks:
		m.fit(Layout.ratio() * vp.scaling_3d_scale, 2.0 * _cam_dist * tan(deg_to_rad(VFOV) * 0.5) / tall)


## A person's character, as the office shows it (its cast, or the office's stand-in; in a sport world an athlete, one
## of its bots too), under `parent`; null when there is none.
static func make_character(id: String, office: Node, parent: Node3D) -> OfficeCharacter:
	var p := WorldFeed.person(id)
	if p.is_empty():
		return null
	var tree := Engine.get_main_loop() as SceneTree
	var packs := tree.root.get_node_or_null("Packs")
	var def: Dictionary = {}
	var dir := ""
	var pack := ""
	var src: OfficeCharacter = null
	if office != null and "characters" in office:
		src = (office.get("characters") as Dictionary).get(id)
	if src != null and not src.pack_dir.is_empty():
		def = src.def
		dir = src.pack_dir
		pack = String(src.get_meta("cast", "")).get_slice(":", 0)
	elif office is SportWorld and not Athletes.def_of(id).is_empty():
		# a sport world's person it does not show (not in the club now; the app opens the padel game in a club only
		# once its people are made: main.gd's open_padel): an athlete all the same, as the world would make them
		def = Athletes.def_of(id)
		dir = PackIndex.pack_dir(Athletes.PACK)
		pack = Athletes.PACK
	else:
		var ref := String((p.get("avatar", {}) as Dictionary).get("cast", ""))
		var cp := ref.split(":", true, 1)
		def = WorldTheme.cast_def(cp[0], cp[1] if cp.size() > 1 else "")
		if def.is_empty() or String(def.get("kind", "person")) == "pet":
			var ids := PackedStringArray()
			for cd: Dictionary in PackIndex.manifest(Office.STAND_IN_PACK).get("cast", []):
				if String(cd.get("kind", "person")) != "pet":
					ids.append(String(cd.get("id", "")))
			if ids.is_empty():
				return null
			ids.sort()
			cp = PackedStringArray([Office.STAND_IN_PACK, ids[id.hash() % ids.size()]])
			def = PackIndex.character(cp[0], cp[1])
		dir = PackIndex.pack_dir(cp[0])
		pack = cp[0]
	if def.is_empty() or dir.is_empty():
		return null
	var scene := AppQuit.load_now(dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		return null
	var c := OfficeCharacter.new()
	parent.add_child(c)
	if not c.setup(p, def, dir, scene, packs != null and bool(packs.call("downloaded", pack))):
		c.queue_free()
		return null
	return c


## What the person wears in the office (hat, back, outfit, aura, sport gear) goes on in the arena too.
func _dress(c: OfficeCharacter, id: String) -> void:
	var shop: Dictionary = Feed.snapshot.get("shop", {}) if typeof(Feed.snapshot.get("shop")) == TYPE_DICTIONARY else {}
	var inv: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	var worn: Dictionary = inv.get("worn", {})
	if worn.is_empty():
		return
	var catalog := {}
	for it: Variant in shop.get("catalog", []):
		if typeof(it) == TYPE_DICTIONARY:
			catalog[String((it as Dictionary).get("id", ""))] = it
	Wear.dress(c, worn, catalog, Wear.SLOTS)


func _fallback_body(colour: Color, parent: Node3D) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.32
	cap.height = 1.5
	mi.mesh = cap
	mi.material_override = _solid(colour, 0.5)
	mi.position.y = 0.75
	parent.add_child(mi)
	return mi


## The racket goes in the racket hand (Athletes.racket_bone: an athlete's right, the office's bots' free hand), else
## beside the body.
## Puts the racket in the character's hand (true), else beside the stand-in body (false).
func _hold(rk: PadelRacket, c: OfficeCharacter, tilt: Node3D) -> bool:
	var bone := Athletes.racket_bone(c)
	if c != null and c.skeleton != null and c.skeleton.find_bone(bone) >= 0:
		var att := BoneAttachment3D.new()
		att.name = "RacketHand"
		att.bone_name = bone
		c.skeleton.add_child(att)
		att.add_child(rk)
		# the grip in the fist, the head out along the forearm's swing (set in the bone's own frame; see the tests'
		# hand check for how it was found)
		var s := 1.0 / maxf(0.001, c.skeleton.get_bone_global_rest(c.skeleton.find_bone(bone)).basis.get_scale().x)
		rk.scale = Vector3.ONE * s * _rig_scale(c)
		rk.position = Vector3(0, -0.02, 0) * s
		rk.rotation = Vector3(deg_to_rad(90), 0, 0)
		return true
	rk.position = Vector3(0.38, 0.55, 0.1)
	rk.rotation = Vector3(0.3, 0, -0.5)
	tilt.add_child(rk)
	return false


## The racket in the hand, sized in the world: bone and model scales differ from cast to cast, so once the hand has
## its pose (a few frames in) the racket is scaled to RACKET_SIZE times its own length, whatever the rig.
func _size_racket(d: Dictionary) -> void:
	if bool(d.get("sized", false)) or d.racket == null:
		return
	d["frames"] = int(d.get("frames", 0)) + 1
	if int(d.frames) < 3:
		return
	var rk := d.racket as PadelRacket
	var gs := rk.global_transform.basis.get_scale()
	var tilt_s := (d.tilt as Node3D).global_transform.basis.get_scale()
	var k := (gs.x + gs.y + gs.z) / maxf(0.0001, tilt_s.x + tilt_s.y + tilt_s.z)
	if k > 0.0001:
		rk.scale *= RACKET_SIZE / k
	d["sized"] = true


## Turns the racket about its handle so the face shows: the hand's pose decides where the racket points, the
## turn only shows its face (as the reference game draws it), most of the way.
func _face_camera(rk: PadelRacket) -> void:
	var gt := rk.global_transform
	var axis := gt.basis.y.normalized()
	var to_cam := cam.global_position - gt.origin
	var want := to_cam - axis * to_cam.dot(axis)
	var face := gt.basis.z - axis * gt.basis.z.dot(axis)
	if want.length() < 0.001 or face.length() < 0.001:
		return
	want = want.normalized()
	face = face.normalized()
	if face.dot(want) < 0.0:
		want = -want   # both sides of the head look the same: turn the nearer one to the camera
	var ang := atan2(axis.dot(face.cross(want)), face.dot(want))
	rk.rotate_object_local(Vector3.UP, ang * 0.75)


## An athlete's racket in a stroke, and in the winner's dance at the end: held as the stroke holds it (stroke_hold),
## not turned to the camera (_face_camera), which at a backhand swings the rim into the head, and in the dance's spin
## the rim into the face. The hold blends in as the stroke fades in, over the same time (_stroke's fade; the dance's
## is the base layer's own), and back over the base layer's own fade, as the body goes back to its stance. The blend
## only turns the racket about its handle and drops its head, so it stays along the forearm, and it starts from the
## nearer of the face's two sides (they look the same: _face_camera): a straight slerp from the far side swung it
## round in a few frames, a flick. The turn to the camera goes on meanwhile, so it comes back where it would be.
## In a backhand, a volley and a smash the held face also turns a little toward the camera (_turn_racket): its weight
## comes in over TURN_IN, in full TURN_AT into the stroke's clip (its clock starts with the clip: _sync_player), and
## goes out over the next stroke's fade (a forehand right after) or the base layer's, as the hold.
## Anyone else's racket turns to the camera as ever.
func _hold_racket(d: Dictionary, c: OfficeCharacter, dt: float) -> void:
	var rk: PadelRacket = d.racket
	if rk == null or not bool(d.get("in_hand", false)) or not Athletes.is_athlete(c):
		return
	d["face_q"] = rk.quaternion
	var stroke := c.act in Athletes.PADEL_STROKES
	var fade := float(d.get("stroke_fade", 0.1)) if stroke else c.usual_fade()
	var w := float(d.get("hold_w", 0.0))
	if stroke or c.act == "dance":
		w = minf(1.0, w + dt / maxf(0.001, fade))
	else:
		w = maxf(0.0, w - dt / maxf(0.001, fade))
	d["hold_w"] = w
	var tw := maxf(0.0, float(d.get("turn_w", 0.0)) - dt / maxf(0.001, fade))
	if c.act in STROKE_TURNS:
		# its clip's time over its pace as this frame draws it
		var t := float(d.get("stroke_t", 0.0)) + dt * float(d.get("stroke_k", 1.0))
		d["stroke_t"] = t
		var own := clampf((t - (TURN_AT - TURN_IN)) / TURN_IN, 0.0, 1.0)
		if own > 0.0 and own >= tw:
			d["turn_max"] = STROKE_TURNS[c.act]   # its own turn from here on (the last stroke's is out by now)
		tw = maxf(tw, own)
	d["turn_w"] = minf(tw, w)
	d["turn_dt"] = dt   # the frame's time, and the turn as the last frame drew it: the turn changes from it (TURN_RATE)
	d["turn_from"] = float(d.get("turn", 0.0))
	if w <= 0.0 or w >= 1.0:
		d.erase("twist")
		if w <= 0.0:
			d.erase("turn")
			return
	var q := stroke_hold()
	if w < 1.0:
		# the camera's turn about the handle (_face_camera's, from the hand's hold): of the two sides, the one nearer
		# the hold as the blend starts, then the one nearer the last frame's
		var r := _held(0.0, 0.0).inverse() * (d["face_q"] as Quaternion)
		var last := float(d.get("twist", 0.0))
		var twist := last + wrapf(2.0 * atan2(r.y, r.w) - last, -PI / 2.0, PI / 2.0)
		d["twist"] = twist
		var s := smoothstep(0.0, 1.0, w)
		q = _held(twist * (1.0 - s), s)
	d["hold_q"] = q
	# with the last frame's turn toward the camera until _turn_racket sets this frame's (as drawn)
	rk.quaternion = q * Quaternion(Vector3.UP, float(d.get("turn", 0.0)) if float(d["turn_w"]) > 0.0 else 0.0)


## The held racket's face turned toward the camera in a backhand, a volley and a smash (STROKE_TURNS; its weight:
## _hold_racket). Once the skeleton has the frame's pose (skeleton_updated: the hand where it is drawn; the view syncs
## before the clips move), the racket turns about its own handle by the angle that shows its face most, at most the
## stroke's turn, times the turn's weight: its head stays where the hold has it, and turned in full its face never shows
## less than the hold's but for the frames it rolls over to its other side. Of the face's two sides the nearer (kept
## past edge-on by TURN_KEEP): where they swap, the face is edge-on and turned either way reads the same (the racket is
## the same on both sides and about its handle), and the turn goes over to the other side at TURN_RATE. Both from the
## turn the last frame drew, so the same however often the skeleton updates in a frame.
func _turn_racket(d: Dictionary) -> void:
	var rk: PadelRacket = d.racket
	var tw := float(d.get("turn_w", 0.0))
	var att := rk.get_parent() as BoneAttachment3D if rk != null else null
	var c: OfficeCharacter = d.char
	if tw <= 0.0:
		d["turn"] = 0.0   # none drawn (_hold_racket): the next turn comes in from none
	if tw <= 0.0 or att == null or c == null or c.skeleton == null or not d.has("hold_q"):
		return
	var q: Quaternion = d["hold_q"]
	var hand := c.skeleton.global_transform * c.skeleton.get_bone_global_pose(att.bone_idx)
	var to_cam := cam.global_position - hand * Transform3D(Basis(q).scaled(rk.scale), rk.position) * PadelRacket.HEAD
	# the face's normal turned `a` about the handle is the hold's X times sin a plus its Z times cos a (as drawn: the
	# hand's basis with the body's squash and stretch)
	var b := hand.basis * Basis(q)
	var most := float(d.get("turn_max", 0.0))
	var from := float(d.get("turn_from", 0.0))
	var keep := signf(from) * most * TURN_KEEP
	var best := wrapf(atan2(b.x.dot(to_cam), b.z.dot(to_cam)), -PI / 2.0 + keep, PI / 2.0 + keep)
	var turn := clampf(best, -most, most) * smoothstep(0.0, 1.0, tw)
	var most_step := TURN_RATE * float(d.get("turn_dt", 0.0))
	turn = from + clampf(turn - from, -most_step, most_step)
	d["turn"] = turn
	rk.quaternion = q * Quaternion(Vector3.UP, turn)


## A held racket's player once the skeleton has the frame's pose (skeleton_updated): an athlete's racket turns toward the
## camera (_turn_racket); then, in the frame that draws the player's stroke's clip nearest its contact (_ball_met: the
## ball's pull, _pulled), the ball's centre goes to the racket head as drawn, the hit's sparks come from there, and the
## player's reach for that stroke is learnt from it (_reach). The ball stays there till the match lets it go.
func _posed(d: Dictionary) -> void:
	if Athletes.is_athlete(d.char):
		_turn_racket(d)
	var pull: Dictionary = d.get("pull", {})
	if _ball_met != int(d.i) or pull.is_empty() or not _ball.visible:
		return
	_ball_met = -1   # once a frame, however often the skeleton updates in it
	var head := _head(d)
	head.y = maxf(head.y, BALL_R)   # a backhand's racket head may be lower than the ball's radius: the ball on the court
	# the head as drawn may be a little off the one the pull aimed at (a guest's player on the host goes where the guest
	# says): at most BALL_PULL from where the ball would be
	var near: Array = pull.near
	var met := (near[0] as Vector3) + (head - (near[0] as Vector3)).limit_length(float(near[1]))
	pull["met"] = true
	pull["contact"] = met
	_place_ball(met, true)
	for e: Array in pull.get("fx", []):
		_spark(e, met)
	pull["fx"] = []
	var rig: Node3D = d.rig
	var own: Dictionary = d.get("reach", {})
	var act := String(pull.act)
	var here := Transform3D(Basis(Vector3.UP, rig.rotation.y), rig.position).affine_inverse() * head
	own[act] = (own[act] as Vector3).lerp(here, 0.5) if own.has(act) else here
	d["reach"] = own
	if bool(pull.get("hit", false)) and _ball_free:
		_let_go_from(met, _ball_sim)   # the match has let the ball go: it leaves from here
		d.erase("pull")


## Where the player's racket head is as drawn (the skeleton's pose, the racket as turned in the hand).
func _head(d: Dictionary) -> Vector3:
	var rk: PadelRacket = d.racket
	var c: OfficeCharacter = d.char
	var att := rk.get_parent() as BoneAttachment3D
	var hand := c.skeleton.global_transform * c.skeleton.get_bone_global_pose(att.bone_idx)
	return hand * Transform3D(Basis(rk.quaternion).scaled(rk.scale), rk.position) * PadelRacket.HEAD


## The racket's turn in the hand in a stroke (_hold_racket): the hand's hold (_hold), its head dropped STROKE_DROP.
static func stroke_hold() -> Quaternion:
	return _held(0.0, 1.0)


## The racket's turn in the hand: the hand's hold (_hold), turned `twist` radians about its handle, its head dropped
## `drop` times STROKE_DROP in the plane of its face.
static func _held(twist: float, drop: float) -> Quaternion:
	var hand := Quaternion(Vector3.RIGHT, PI / 2.0)
	return hand * Quaternion(Vector3.UP, twist) * Quaternion(Vector3.BACK, STROKE_DROP * drop)


## Metres per model unit in the character's skeleton (bones are in model units).
static func _rig_scale(c: OfficeCharacter) -> float:
	var m := float(c.info.get("metresPerModelUnit", 1.0))
	return 1.0 / maxf(0.001, m) if m > 0.0 else 1.0


# --- each frame ------------------------------------------------------------------------------------------------------

## Draws the match as it is now. `real_dt`: seconds since the last frame (animations). `foresee`: strokes start ahead of
## their hits (_sync_player); not where this screen does not run the match's rules (a live match's guest: its ball
## leaves as the host's word comes) or the match does not go on (the leave dialog). `real_ball`: the ball the marks go by,
## where it is not the one drawn (a live match's guest: PadelLive.ball).
func sync(sim: PadelSim, real_dt: float, foresee := true, real_ball: PadelSim.Ball = null) -> void:
	_t += real_dt
	if sim.state != _last_state:
		if sim.state == "end":
			_end_t = 0.0
		elif _last_state == "end":
			_end_t = -1.0
		_last_state = sim.state
	if _end_t >= 0.0:
		_end_t += real_dt * sim.slow
	var b := sim.ball
	var dts := maxf(0.0, sim.t - _sim_t)   # the match's time in this frame: none while it holds the ball or stands still
	_sim_t = sim.t
	_ball_sim = at(b.x, b.y, b.z) + Vector3(0, BALL_R, 0)
	_ball_free = sim.hitstop == 0
	for i in mini(players.size(), sim.players.size()):
		_sync_player(sim, sim.players[i], players[i], real_dt, foresee)
	# the ball (hidden before the serve) and its shadow
	var show_ball := sim.state in ["serve", "play", "point", "end"]
	_ball.visible = show_ball
	_shadow.visible = show_ball
	if show_ball:
		var bp := _drawn_ball(sim, dts, real_dt)
		_place_ball(bp)
		var hot := b.fire or b.ps
		_ball_mat.albedo_color = Color("ffb347") if b.fire else Color("e8f04a")
		_ball_mat.emission = Color("ff5a1a") if b.fire else (Color("ffd23f") if b.ps else Color("9fbf10"))
		_ball_mat.emission_energy_multiplier = 2.4 if hot else 0.55
		_ball_glow.visible = hot
		if hot:
			(_ball_glow.material_override as StandardMaterial3D).albedo_color = Color(1.0, 0.85, 0.3, 0.45) if b.ps else Color(1.0, 0.5, 0.12, 0.35)
		_trail_step(bp, b, sim)
	else:
		for d: Dictionary in players:
			_drop_pull(d)
		_let_go_from(Vector3.ZERO, Vector3.ZERO, BALL_LET_GO)
		_trail_pts.clear()
		_trail_fire.clear()
		_trail.visible_instance_count = 0
	_sparks(sim, show_ball)
	for m in _marks:
		m.follow(sim, real_ball if real_ball != null else b, real_dt)
	# the coffee mug
	_mug.visible = not sim.mug.is_empty()
	if _mug.visible:
		_mug.position = at(float(sim.mug.x), float(sim.mug.y))
		_mug.rotation.y = -float(sim.mug.dir)
		_mug.position.y = 0.06 + absf(sin(float(sim.mug.t) * 9.0)) * 0.05
	# the glass lights up where the ball hit it
	for wi in 2:
		var f := float(sim.glass_fx[wi])
		_glass_mats[wi].emission_energy_multiplier = f * 1.8
		_glass_mats[wi].albedo_color.a = 0.16 + 0.3 * f
	# the string lights breathe
	for i in _bulbs.size():
		var k := 0.6 + 0.4 * sin(2.0 * _t + 1.3 * i)
		((_bulbs[i].material_override) as StandardMaterial3D).albedo_color = Color(BULBS[i % 4]) * (1.6 + 2.2 * k)
	crowd.update(_t, sim.cheer, sim.wave_x, _end_t, _ball.position if show_ball else Vector3.ZERO)
	_camera(sim, real_dt)


func _trail_step(bp: Vector3, b: PadelSim.Ball, sim: PadelSim) -> void:
	if b.hits == 0 and not b.live:
		_trail_pts.clear()
	_trail_pts.push_front(bp)
	_trail_fire.push_front(b.fire or b.ps)
	while _trail_pts.size() > 9:
		_trail_pts.pop_back()
		_trail_fire.pop_back()
	var n := _trail_pts.size()
	_trail.visible_instance_count = n
	for i in n:
		var a := 1.0 - float(i) / 9.0
		var s := 0.4 + 0.5 * a
		_trail.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ONE * s), _trail_pts[i]))
		var col := Color(1.0, (120.0 + 80.0 * a) / 255.0, 0.16, 0.45 * a) if _trail_fire[i] else Color(1.0, 1.0, 0.86, 0.3 * a)
		_trail.set_instance_color(i, col)
	if b.fire and b.live and sim.hitstop == 0:
		particles.flames(bp, Vector3(b.vx, b.vy, b.vz))


# --- the ball at the racket (BALL_LET_GO) ------------------------------------------------------------------------------

## Where the ball is drawn in this frame: the match's ball with its offset as it leaves a racket, or as a player's pull
## draws it around their hit (_pulled); never under the court. `dts`: the match's time in this frame, `dt` the frame's.
func _drawn_ball(sim: PadelSim, dts: float, dt: float) -> Vector3:
	_ball_off_t += dts
	var drawn := _ball_sim + _ball_off * (1.0 - smoothstep(0.0, BALL_LET_GO, _ball_off_t))
	_ball_met = -1
	# one racket at a time: the one whose hit came last or comes first (a player at the net may foresee a hit that comes
	# after the other's): the other's pull starts once that one's is done
	var d := _pulling()
	if not d.is_empty():
		drawn = _pulled(sim, d, drawn, dt)
	drawn.y = maxf(drawn.y, BALL_R)
	return drawn


## The player whose pull draws the ball now ({}: none): of those with one, the one whose hit comes first (the step the
## match hit it at, or will: a pull's `hit_f`).
func _pulling() -> Dictionary:
	var first := {}
	for d: Dictionary in players:
		if d.has("pull") and (first.is_empty() or int(d.pull.hit_f) < int(first.pull.hit_f)):
			first = d
	return first


## The ball as `d`'s pull draws it (`drawn`: where it is drawn without it). Before the player's stroke meets it, its path
## bends toward where the racket head will be at the clip's contact (_reach_at) over the time left to it on the clip's
## clock: as the match's ball comes in (at its own speed and as much more as the bend needs, the same in each frame: a
## straight bend), or, once the match has hit it or holds it, from where it was drawn then. In the frame that draws the
## clip nearest its contact, at the racket head (_posed). Met before the match hits it (a hit a step or two later than
## foreseen), it waits there. Hit, it flies on from there on the match's way out at the match's speed (`dt`: the frame's
## time) while the match still holds it (a smash's hold: the clip meets the ball before the hold ends), and the match
## lets it go from where it is then.
func _pulled(sim: PadelSim, d: Dictionary, drawn: Vector3, dt: float) -> Vector3:
	var pull: Dictionary = d.pull
	var c: OfficeCharacter = d.char
	if bool(pull.get("met", false)):
		var at_head: Vector3 = pull.contact
		if bool(pull.get("hit", false)):
			# (met long before the match lets it go, a power shot's drive started ahead of it: it stays there till then)
			if sim.hitstop <= 2:
				at_head += Vector3(sim.ball.vx * KX, sim.ball.vz * KY, sim.ball.vy * KZ) * dt * sim.slow
				pull["contact"] = at_head
			if _ball_free:
				_let_go_from(at_head, _ball_sim)   # the match lets it go: it goes back to its path from here
				d.erase("pull")
		return at_head
	var lead := _lead_of(String(pull.act))
	var clip_t := float(d.get("clip_t", 0.0))
	var adv := float(d.get("clip_adv", 0.0))   # the clip's time this frame
	if c == null or c.act != String(pull.act) or (bool(pull.get("fresh", false)) and clip_t > lead + adv):
		_drop_pull(d)   # its stroke ended, another took its place, or it met the ball's way while it waited for another's
		return _ball_sim + _ball_off
	var contact := clip_t >= lead - 0.5 * adv   # the frame nearest the clip's contact
	# the time left to the frame that will draw the contact, frames as long as this one: at 30 frames a second it may come
	# a step before the contact itself, and the ball is at the racket head then
	var gone := float(d.get("clip_step", 0.0))
	var left := maxf(0.0, lead - clip_t) / maxf(0.001, float(d.get("clip_k", 1.0)))
	if adv > 0.0 and not contact:
		left = ceilf((lead - 0.5 * adv - clip_t) / adv - 0.01) * gone
	var p := float(pull.get("p", 0.0))
	var fresh := bool(pull.get("fresh", false))
	if contact:
		p = 1.0
	elif fresh:
		pull.erase("fresh")   # its first frame draws the ball where it is
	else:
		p += (1.0 - p) * (gone / (gone + left) if gone + left > 0.0 else 1.0)   # this frame's share of the way left
	pull["p"] = p
	var come := String(pull.mode) == "come"
	var step_in: Vector3 = pull.get("step", Vector3.ZERO)   # as it comes in to the hit (the look's)
	# where it would be now on its way to the hit (come): its place as it is hit and its last steps there (a bounce on the
	# way changes the match's own); else where the match has it
	var on_way := _ball_sim
	if come:
		on_way = (pull.hit_at as Vector3) - step_in * float(int(pull.hit_f) - sim.frame - 1)
	var to := _reach_at(sim, d, pull, 0.0 if contact else left, on_way, step_in if come else Vector3.ZERO)
	# at most BALL_PULL a step more than its own way (its speed now, or as it came in) from where the last frame drew it
	var b := sim.ball
	var way := maxf(step_in.length(), Vector3(b.vx * KX, b.vz * KY, b.vy * KZ).length() * PadelSim.DT * sim.slow)
	var most := (BALL_PULL + way) * gone / PadelSim.DT
	if contact:
		_ball_met = int(d.i)
		pull["near"] = [_ball.position, INF if fresh else most]
		return to
	if come:
		# its offset from its path grows to the one from its way to the hit to where a ball flying into the racket head at
		# that speed would be, as many steps before the head as the time left holds. So its last step into the head is as
		# long as its own, a contact a step before the hit too
		var at := drawn + (to - step_in * (left / PadelSim.DT) - on_way) * p
		return at if fresh else _ball.position + (at - _ball.position).limit_length(most)
	return (pull.from as Vector3).lerp(to, smoothstep(0.0, 1.0, p))


## Where `d`'s racket head will be at its stroke's contact (a pull's target), `left` s from now: its reach (_reach) from
## the player's place then (the look's, PadelSim.next_hit; else where it is: the match holds the ball), as they will face
## then: toward the ball step by step as they turn (_sync_player), which goes on from `ball` by `by` a step.
func _reach_at(sim: PadelSim, d: Dictionary, pull: Dictionary, left: float, ball: Vector3, by: Vector3) -> Vector3:
	var rig: Node3D = d.rig
	var place: Vector3 = rig.position
	if pull.has("place"):
		place = Vector3((pull.place as Vector3).x, rig.position.y, (pull.place as Vector3).z)
	var yaw := rig.rotation.y
	if sim.state in ["play", "serve"]:
		var n := maxi(0, roundi(left / PadelSim.DT))
		for i in range(1, n + 1):
			var to_ball := ball + by * float(i) - rig.position.lerp(place, float(i) / n)
			to_ball.y = 0.0
			yaw = lerp_angle(yaw, _play_yaw(float(d.side), to_ball), PadelSim.DT * TURN_TO_BALL)
	return Transform3D(Basis(Vector3.UP, yaw), place) * _reach(d, String(pull.act))


## Where `d`'s racket head is at the contact of their stroke `act`, in their own frame: as at their last contacts
## (_posed), else as at an athlete's (GAME_REACH), else the club's (Athletes.racket_reach: the office's pong).
func _reach(d: Dictionary, act: String) -> Vector3:
	var own: Dictionary = d.get("reach", {})
	if own.has(act):
		return own[act]
	if Athletes.is_athlete(d.char) and GAME_REACH.has(act):
		return GAME_REACH[act]
	var club: Variant = Athletes.racket_reach(d.char, act)
	return club if club is Vector3 else Vector3(0.0, 0.9, 0.4)


## The ball's centre drawn at `p`, its shadow under it; `trail`: the trail's newest place too (moved after the trail's
## step: _posed).
func _place_ball(p: Vector3, trail := false) -> void:
	_ball.position = p
	var s := maxf(0.35, 1.0 - (p.y - BALL_R) / KY / 220.0)
	_shadow.position = Vector3(p.x, 0.066, p.z)
	_shadow.scale = Vector3(s * 1.2, 1, s * 0.9)
	(_shadow.material_override as StandardMaterial3D).albedo_color = Color(1, 1, 1, s)
	if trail and not _trail_pts.is_empty():
		_trail_pts[0] = p
		_trail.set_instance_transform(0, Transform3D(Basis().scaled(Vector3.ONE * 0.9), p))


## The ball leaves `from` (drawn there in this frame) for the match's ball at `sim_pos`, back on its path over
## BALL_LET_GO of the match's time; `t` of it gone already.
func _let_go_from(from: Vector3, sim_pos: Vector3, t := 0.0) -> void:
	_ball_off = from - sim_pos
	_ball_off_t = t


## `d` hit the ball: the other player's pull (a hit foreseen that this one came before) ends.
func _drop_others(d: Dictionary) -> void:
	for o: Dictionary in players:
		if int(o.i) != int(d.i) and o.has("pull"):
			_drop_pull(o)


## Ends `d`'s pull: the ball goes back to its own path from where it was last drawn (the racket head, once met), and
## sparks waiting for the contact come from there.
func _drop_pull(d: Dictionary) -> void:
	var pull: Dictionary = d.get("pull", {})
	if pull.is_empty():
		return
	var from: Vector3 = pull.contact if bool(pull.get("met", false)) else _ball.position
	for e: Array in pull.get("fx", []):
		_spark(e, from)
	_let_go_from(from, _ball_sim)
	d.erase("pull")


## Starts `d`'s pull for the stroke just started: "come" (ahead of its hit: the ball comes in on the match's path; `nh`:
## the look's hit, seen in `sim` now) or "from" (the match holds the ball or has hit it: from where it is drawn).
func _start_pull(d: Dictionary, mode: String, nh := {}, sim: PadelSim = null) -> void:
	_drop_pull(d)
	var c: OfficeCharacter = d.char
	if c == null or not bool(d.get("in_hand", false)):
		return
	var pull := {"mode": mode, "act": c.act, "p": 0.0, "fresh": true, "fx": []}
	if mode == "come":
		_aim_pull(pull, nh, sim)
	else:
		pull["from"] = _ball.position
		pull["hit"] = true
	d["pull"] = pull


## A "come" pull's aim from the look's hit `nh` (seen in `sim` now): its step, the ball's place as it is hit and its
## last step there, the player's place then.
static func _aim_pull(pull: Dictionary, nh: Dictionary, sim: PadelSim) -> void:
	pull["hit_f"] = sim.frame + int(nh.steps)
	pull["hit_at"] = at(float(nh.hx), float(nh.hy), float(nh.hz)) + Vector3(0, BALL_R, 0)
	pull["step"] = Vector3(float(nh.hvx) * KX, float(nh.hvz) * KY, float(nh.hvy) * KZ) * PadelSim.DT * sim.slow
	pull["place"] = at(float(nh.px), float(nh.py))


## The match hit the ball for `d`'s stroke started ahead of it (_sync_player): its pull lets the ball go once it has met
## it and the match no longer holds it; not met yet (the hit came before the clip's contact), the ball goes on to the
## racket head from where it is drawn.
func _pull_hit(d: Dictionary) -> void:
	var pull: Dictionary = d.get("pull", {})
	if pull.is_empty():
		return
	pull["hit"] = true
	if not bool(pull.get("met", false)) and String(pull.mode) == "come":
		pull["mode"] = "from"
		pull["from"] = _ball.position
		pull["p"] = 0.0
		pull.erase("place")


## The steps' sparks and rings (play_fx) drawn in this frame: one near the ball where the ball is drawn, a hit's where
## its racket meets the ball (at the contact: _posed), any other where the match has it.
func _sparks(sim: PadelSim, show_ball: bool) -> void:
	for e: Array in _fx_wait:
		var p := at(float(e[1]), float(e[2]), float(e[3]))
		if not show_ball or p.distance_to(_ball_sim) > SPARK_NEAR:
			_spark(e, p)
			continue
		var pull := {}
		for d: Dictionary in players:
			if int((d.get("pull", {}) as Dictionary).get("hit_f", -1)) == sim.frame:
				pull = d.pull
		if pull.is_empty():
			_spark(e, p + _ball.position - _ball_sim)
		elif bool(pull.get("met", false)):
			_spark(e, pull.contact)
		else:
			(pull.fx as Array).append(e)
	_fx_wait.clear()


## One spark burst ("k") or ring ("r") of the match's (PadelSim.FX_CODES) at `p`.
func _spark(e: Array, p: Vector3) -> void:
	if String(e[0]) == "k":
		particles.sparks(p, Color(String(e[4])), int(e[5]), float(e[6]))
	else:
		particles.ring(p, Color(String(e[4])), float(e[5]))


## When the stroke `act`'s clip meets the ball, seconds into it (Athletes.PADEL_STROKES, the office's pong).
static func _lead_of(act: String) -> float:
	var t: Array = Athletes.PADEL_STROKES.get(act, Athletes.OFFICE_STROKES.get(act, Athletes.OFFICE_STROKES["pong"]))
	return float(t[1])


## The pace `c`'s clip `act` plays at now: its seconds a second (the tree's time scale; 1 for a clip with none).
static func _clip_pace(c: OfficeCharacter, act: String) -> float:
	var v: Variant = c.anim_tree.get("parameters/ts_%s/scale" % act) if c.anim_tree != null else null
	return float(v) if v != null else 1.0


## A swing for a hit of the match: the character's stroke for it (Athletes.padel_stroke: an athlete's smash for a smash
## or a high power shot, a volley for a ball taken before it bounced, else a forehand or a backhand by the ball's
## `side` of the player; the office's casts: pong, as on every hit before). `steps`: the hit is that many of the
## match's steps ahead (_sync_player), and the stroke is paced so that its clip meets the ball then, as the ball leaves.
## 0: the hit is now (one not foreseen, or a smash's or a power shot's: their hold keeps the ball as long), and the
## stroke plays quicker, its racket on the ball as soon as the office's pong's would be (a smash's clip quicker still:
## GAME_SMASH_LEAD; its act as long). It fades in over the club's fade at its pace (Athletes.quickest_lead: the same
## share of its clip), so its clip is the pose alone by the time it meets the ball, as the club plays it. Keeps that
## fade in `d` (-1: the character's own, for the office's casts) and starts the clock the racket's turn reads
## (_hold_racket): the clip's time over the pace it plays at when started at the hit; and the clip's own clock (the
## ball's pull reads it: _clip_clock, _pulled). `hold`: the steps the match still holds the ball, for a smash that cuts a
## stroke (0: none cut): it plays as SMASH_CUT says.
func _stroke(d: Dictionary, c: OfficeCharacter, hit: String, side: float, steps: int, step: float, hold := 0) -> void:
	var sw := Athletes.padel_stroke(c, hit, side)
	var act := String(sw["act"])
	var lead := float(sw["lead"])
	var pong := float(Athletes.OFFICE_STROKES["pong"][1])
	var own := maxf(1.0, lead / pong)
	var k := own
	if steps > 0:
		k = lead / (steps * PadelSim.DT)
	elif act == "smash":
		k = maxf(1.0, GAME_SMASH_LEAD / pong)
	var cut: Vector2 = SMASH_CUT.get(c.act, Vector2.ZERO) if hold > 0 and act == "smash" else Vector2.ZERO
	if cut.y > 0.0:
		k = (lead - cut.x) / (hold * PadelSim.DT)
	c.pace(act, k)
	var fade := Athletes.quickest_lead(c) / k if Athletes.is_athlete(c) else -1.0
	if cut.y > 0.0 and fade >= 0.0:
		fade = cut.y
	var again := c.move == act   # the same clip still plays (do_act does not start it again): its clock goes on
	c.do_act(act, float(sw["secs"]) / (k if steps > 0 else own), -1.0, fade)
	d["stroke_fade"] = fade
	d["stroke_own"] = own
	d["stroke_k"] = k / own if steps > 0 else 1.0
	d["stroke_t"] = -step * float(d["stroke_k"])   # its clip starts at the tree's next step: this frame draws its start
	d["clip_k"] = _clip_pace(c, act)
	if not again:
		d["clip_t"] = -step * float(d["clip_k"])   # its own time, as this frame draws it (_clip_clock): 0
	d["clip_on"] = {"act": act, "k": k, "from": cut.x} if cut.x > 0.0 else {}


## `d`'s clip goes on by this frame's time at the pace it plays at now (its clock starts with its stroke: _stroke; as this
## frame draws it). A smash that cut a stroke goes on from part way into its clip (SMASH_CUT): the frame after its first
## (which still draws the stroke cut alone: the fade starts there) plays up to there, and the one after puts the clip's
## own pace back.
func _clip_clock(d: Dictionary, c: OfficeCharacter, step: float) -> void:
	var adv := step * float(d.get("clip_k", 1.0))
	var on: Dictionary = d.get("clip_on", {})
	if not on.is_empty() and adv > 0.0:
		if float(on.from) <= 0.0:
			c.pace(String(on.act), float(on.k))
			d["clip_on"] = {}
		elif float(d.clip_t) > -0.5 * adv:
			c.pace(String(on.act), float(on.k) * (adv + float(on.from)) / adv)
			d["clip_t"] = float(d.clip_t) + float(on.from)
			on["from"] = 0.0
	d["clip_t"] = float(d.get("clip_t", 0.0)) + adv
	d["clip_adv"] = adv
	d["clip_step"] = step


## A person's player's hit (or a live guest's on the host: REPACE) foreseen again while its early stroke runs to its
## contact: the stroke is paced again to meet the ball at the hit foreseen now (within REPACE), its act as long as its
## clip then, and the ball's pull goes to the player's place then. No hit foreseen now, or a smash or a power shot
## (pressed after the look: their stroke starts at the hit), keeps the stroke as it is.
func _look_again(sim: PadelSim, d: Dictionary, c: OfficeCharacter, nh: Dictionary, step: float) -> void:
	if nh.is_empty() or String(nh.kind) in ["smash", "ps"]:
		return
	var n := int(nh.steps)
	var own := float(d.get("stroke_own", 1.0))
	var was := float(d.get("stroke_k", 1.0)) * own
	var ts := float(d.get("clip_k", was)) / maxf(0.001, was)   # the clip's own time scale (1 for the strokes)
	var clip_t := float(d.get("clip_t", 0.0))   # as the last frame drew it: this frame's step and n more to the contact
	var lead := _lead_of(c.act)
	var k := clampf((lead - clip_t) / (step + n * PadelSim.DT) / ts, REPACE.x * own, REPACE.y * own)
	if absf(k - was) > 0.001:
		c.pace(c.act, k)
		d["stroke_k"] = k / own
		d["clip_k"] = _clip_pace(c, c.act)
		var secs := float((Athletes.PADEL_STROKES.get(c.act, Athletes.OFFICE_STROKES["pong"]) as Array)[0])
		c.act_at_least((secs - clip_t) / maxf(0.001, float(d.clip_k)))
	# the hit it meets now: the one foreseen, or where its pace is bound, the step its clip's contact comes at (HIT_SLACK
	# from there: a hit much later gets its own stroke)
	(d.early as Dictionary)["f"] = sim.frame + maxi(0, roundi(((lead - clip_t) / (ts * k) - step) / PadelSim.DT))
	var pull: Dictionary = d.get("pull", {})
	if not pull.is_empty() and String(pull.mode) == "come":
		_aim_pull(pull, nh, sim)


## The leave dialog opens (PadelGame): the match stops under it, so a stroke started ahead of its hit would swing at a
## ball that hangs still, and after the dialog the hit would get a second one. Such a stroke not yet at its contact is
## taken back: the player goes back to the stance as an act ends, and the ball to its own path. The look after the dialog
## foresees the hit again (as one foreseen then: ahead of it, or at it).
func take_back() -> void:
	for d: Dictionary in players:
		var early: Dictionary = d.get("early", {})
		var c: OfficeCharacter = d.char
		if early.is_empty() or c == null or String(early.act).is_empty() or c.act != String(early.act) \
				or float(d.get("clip_t", 0.0)) >= _lead_of(c.act):
			continue
		c.stop_act()
		d.erase("early")
		d.erase("looked")
		_drop_pull(d)


## The screen is narrow (CAM_NARROW: an upright phone): the camera fits the court's width and stands still, and the
## HUD draws its upright layout (PadelHud.UP_W).
func narrow() -> bool:
	return _narrow


func _sync_player(sim: PadelSim, sp: PadelSim.Player, d: Dictionary, dt: float, foresee := true) -> void:
	var rig: Node3D = d.rig
	var tilt: Node3D = d.tilt
	var c: OfficeCharacter = d.char
	_size_racket(d)
	if d.racket != null and bool(d.get("in_hand", false)):
		if float(d.get("hold_w", 0.0)) > 0.0:
			(d.racket as Node3D).quaternion = d["face_q"]   # its turn to the camera goes on from its own (_hold_racket)
		_face_camera(d.racket)
	var want := at(sp.x, sp.y, sp.jump)
	rig.position = want
	# face the net, turned a little toward the camera (so the face shows), and toward the ball in play
	var base := PI / 2.0 if sp.side < 0 else -PI / 2.0
	var to_cam := -0.42 * (1.0 if sp.side < 0 else -1.0)
	var yaw := base + to_cam
	if sim.state in ["play", "serve"]:
		yaw = _play_yaw(sp.side, at(sim.ball.x, sim.ball.y) - want)
	elif sim.state == "end":
		yaw = base + to_cam * 1.7
	rig.rotation.y = lerp_angle(rig.rotation.y, yaw, minf(1.0, dt * TURN_TO_BALL))
	# the loser faints at the end (falls back), squash on a hit
	var faint := PadelSim.ease_back(sp.faint) * PI / 2.0 * 0.92
	tilt.rotation = Vector3(-faint, 0, 0)
	tilt.position.y = 0.0
	var sq := sp.squash * 0.5
	tilt.scale = Vector3(1.0 + 0.12 * sq, 1.0 - 0.1 * sq, 1.0 + 0.12 * sq)
	var rk: PadelRacket = d.racket
	if rk != null:
		rk.set_glow(maxf(sp.ps_fx, 0.22 + 0.08 * sin(6.0 * _t) if sp.ps_ready else 0.0))
	if c == null:
		return
	# moves: a swing on each hit, running, the ready stance, cheers and grumbles
	var speed := Vector2(sp.vx, sp.vy).length()
	var mv := "idle"
	if sim.state in ["play", "serve", "point"]:
		mv = "walk" if speed > 40.0 else Athletes.padel_stance(c)
	elif sim.state == "end":
		mv = "idle"
	# under the leave dialog the match is synced with no time (PadelGame._process), but the players play on: their
	# racket's hold goes with them, over the frame's own time
	var step := dt if dt > 0.0 else get_process_delta_time()
	# a stroke for each hit: started ahead where the match foresees the hit (its clip meets the ball as the ball leaves),
	# else at the hit; the ball drawn at its racket around it (_pulled)
	var early: Dictionary = d.get("early", {})   # the hit foreseen: {f: its step (the sim's frame), act: its stroke}
	if sp.swing > float(d.swing) + 0.3 or (sp.swing >= 0.99 and float(d.swing) < 0.99):
		var kind := String(sp.swing_kind)
		if early.is_empty() or String(early.act).is_empty() or c.act != String(early.act) \
				or sim.frame > int(early.f) + HIT_SLACK or kind in ["smash", "ps"]:
			var hit := "drive"
			if kind == "smash" or (kind == "ps" and sim.ball.z > 30.0):
				hit = "smash"
			elif sim.ball.volley:
				hit = "volley"
			# a stroke running (started ahead) and cut by a smash: SMASH_CUT
			var cut := kind in ["smash", "ps"] and c.act in Athletes.PADEL_STROKES
			_stroke(d, c, hit, (at(sim.ball.x, sim.ball.y) - rig.position).dot(rig.transform.basis.x), 0, step,
				sim.hitstop if cut else 0)
			_drop_others(d)
			if sim.hitstop > 0:
				_start_pull(d, "from")   # the match holds the ball for it: its clip meets the ball then
			else:
				_drop_pull(d)   # it meets the ball after it has gone: the ball keeps to its path
		else:
			_drop_others(d)
			_pull_hit(d)
		if d.has("pull"):
			(d.pull as Dictionary)["hit_f"] = sim.frame
		d.erase("early")
	else:
		if not early.is_empty() and sim.frame > int(early.f) + HIT_SLACK:
			d.erase("early")   # the hit foreseen did not come
			_drop_pull(d)
		# one look a step: the match stays as it is till its next step, so a fast screen's other frames find the same;
		# a person's player (or a live guest's) again while its stroke started ahead runs to its contact (REPACE)
		var again := d.has("early") and sp.ai.is_empty() and not String(early.act).is_empty() \
				and c.act == String(early.act) and float(d.get("clip_t", 0.0)) < _lead_of(c.act)
		if foresee and (not d.has("early") or again) and int(d.get("looked", -1)) != sim.frame:
			d["looked"] = sim.frame
			var nh := sim.next_hit(sp, FORESEE)
			if again:
				_look_again(sim, d, c, nh, step)
			elif not nh.is_empty():
				var n := int(nh.steps)
				var act := ""
				if n >= FORESEE_MIN and not String(nh.kind) in ["smash", "ps"]:
					var hit := "volley" if int(nh.bounces) == 0 and sim.ball.hits >= 1 else "drive"
					# the stroke the ball's side picks at the hit, as one started then would: the ball as it leaves,
					# from the player then, turned to it as the player turns then (_play_yaw)
					var dir := at(float(nh.x), float(nh.y)) - at(float(nh.px), float(nh.py))
					_stroke(d, c, hit, dir.dot(Basis(Vector3.UP, _play_yaw(sp.side, dir)).x), n, step)
					act = c.act
					_start_pull(d, "come", nh, sim)
				d["early"] = {"f": sim.frame + n, "act": act}   # none: its stroke starts at the hit
	_clip_clock(d, c, step)
	d.swing = sp.swing
	_hold_racket(d, c, step)
	if c.act.is_empty():
		if String(d.move) != mv:
			d.move = mv
			c.set_base(mv)
	if mv == "walk" and c.anim_tree != null:
		pass
	# faces: focus while playing, the point's joy or grumble, the end
	var face := "focus" if sim.state in ["play", "serve"] else "neutral"
	if sp.mood == "happy":
		face = "excited" if sim.state == "end" else "happy"
	elif sp.mood == "sad":
		face = "tired" if sim.state == "end" and sp.faint > 0.5 else "grumpy"
	if sp.coffee > 0.0:
		face = "excited"
		d.steam_t = float(d.steam_t) - dt
		if float(d.steam_t) <= 0.0:
			d.steam_t = 0.25
			particles.steam(rig.position, 1)
	if face != String(d.mood):
		d.mood = face
		c.set_expression(face, false, 30.0)
		if sp.mood == "happy" and sim.state == "point" and c.act.is_empty():
			c.do_act("cheer", 1.0)
		elif sp.mood == "sad" and sim.state == "point" and c.act.is_empty():
			c.do_act("grump", 0.9)
	if sim.state == "end" and sim.winner == sp.side and c.act.is_empty() and _end_t > 0.6:
		c.do_act("dance" if fmod(_end_t, 6.0) < 3.2 else "cheer", 2.6)
	c.look_at_point(_ball.global_position if _ball.visible else cam.global_position, 0.8)


## The way a player on `side` faces in play: the net, turned a little toward the camera (so the face shows), and toward
## the ball (`dir`: from the player) where it is more than 0.3 m away. A stroke started ahead of its hit picks its side
## by it (_sync_player): the rig turns toward it as it plays.
static func _play_yaw(side: float, dir: Vector3) -> float:
	var base := PI / 2.0 if side < 0 else -PI / 2.0
	var to_cam := -0.42 * (1.0 if side < 0 else -1.0)
	if dir.length() > 0.3:
		return base + clampf(wrapf(atan2(dir.x, dir.z) - base, -PI, PI), -0.9, 0.9) * 0.7 + to_cam * 0.45
	return base + to_cam


func _camera(sim: PadelSim, dt: float) -> void:
	# match point and the last point's slow motion come a little closer, and the camera follows the ball a little (at
	# the end, the winner); on a narrow screen it stands still (CAM_NARROW). The screen shakes on a smash.
	var want := 0.0
	var focus := Vector3.ZERO
	if not _narrow:
		if sim.slow < 0.5:
			want = 1.0
		elif sim.state == "play" and sim.match_point:
			want = 0.35
		elif sim.state == "end":
			want = 0.55
		if sim.state == "end" and sim.winner != 0:
			var w := sim.player_of(sim.winner)
			focus = at(w.x, w.y) * 0.5
		elif _ball.visible:
			focus = Vector3(_ball.position.x * 0.12, 0, _ball.position.z * 0.05)
	_zoom = lerpf(_zoom, want, minf(1.0, dt * 2.2))
	var t := _cam_base
	var fwd := -t.basis.z
	t.origin += fwd * _zoom * _cam_dist * 0.3 + Vector3(focus.x, 0, focus.z * 0.3)
	var sh := sim.shake * 0.004
	t.origin += Vector3(sin(1.9 * sim.frame) * sh, cos(2.7 * sim.frame) * sh * 0.8, 0)
	cam.transform = t


# --- effects ---------------------------------------------------------------------------------------------------------

## Plays one effect from the match (the codes in PadelSim.FX_CODES; the HUD plays bubbles and lines). Sparks and rings
## wait for the frame's ball (_sparks): a hit's come from where its racket meets the ball.
func play_fx(e: Array) -> void:
	if e.is_empty():
		return
	match String(e[0]):
		"k", "r":
			_fx_wait.append(e)
		"c":
			particles.confetti(at(float(e[1]), float(e[2]), float(e[3])), int(e[4]), float(e[5]))
		"d":
			particles.dust(at(float(e[1]), float(e[2])), int(e[3]))
		"m":
			particles.steam(at(float(e[1]), float(e[2])), int(e[3]))
		"g":
			var wall := int(e[1])
			var x := PadelSim.CX0 + 6.0 if wall < 0 else PadelSim.CX1 - 6.0
			particles.sparks(at(x, float(e[2]), float(e[3])), Color("e6f8ff"), 10, 260.0)
			particles.ring(at(x, float(e[2]), float(e[3])), Color("dff6ff"), 40.0)
		"clear", "trail":
			# a new rally's ball (PadelSim._start_rally), or the match's end: no hit to draw it at a racket
			if String(e[0]) == "clear":
				particles.clear()
				_fx_wait.clear()
			for d: Dictionary in players:
				d.erase("pull")
			_let_go_from(Vector3.ZERO, Vector3.ZERO, BALL_LET_GO)
			_trail_pts.clear()
			_trail_fire.clear()


# --- the screen and the court ------------------------------------------------------------------------------------------

## Where a court point shows on this control (its own coordinates), and whether it is in front of the camera.
func to_screen(world_pos: Vector3) -> Vector2:
	var p := cam.unproject_position(world_pos)
	return p * (size / Vector2(vp.size))


func behind(world_pos: Vector3) -> bool:
	return cam.is_position_behind(world_pos)


## Where a court point shows on this control as the camera at rest shows it (_cam_base: no smash's shake, no step
## closer), for what must hold still while the camera shakes (the finger pad of an upright phone: PadelPad).
func at_rest(world_pos: Vector3) -> Vector2:
	var eye := _cam_base.affine_inverse() * world_pos   # in the camera's own space
	var clip := cam.get_camera_projection() * Vector4(eye.x, eye.y, eye.z, 1.0)
	return Vector2(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5) * size


## The court point (reference-game units) under a point of this control, on the ground; null when it misses.
func court_at(screen: Vector2) -> Variant:
	var px := screen * (Vector2(vp.size) / size)
	var o := cam.project_ray_origin(px)
	var n := cam.project_ray_normal(px)
	if absf(n.y) < 0.0001:
		return null
	var k := -o.y / n.y
	if k <= 0.0:
		return null
	var w := o + n * k
	return Vector2(w.x / KX + NX, w.z / KZ + MIDY)


## The GPU's work for this view, for the benchmark (the arena draws in its own viewport).
func viewport_rid() -> RID:
	return vp.get_viewport_rid()
