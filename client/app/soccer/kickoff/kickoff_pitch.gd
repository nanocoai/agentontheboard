# SPDX-License-Identifier: Apache-2.0
class_name KickoffPitch
extends Node3D
## A self-contained, 42 x 26 metre pitch. The home team defends the west goal.
## Build once in the match's own World3D. Nothing needs a per-frame update.

const Batch := preload("res://app/soccer/kickoff/kickoff_mesh.gd")
const Scenery := preload("res://app/soccer/kickoff/kickoff_scenery.gd")
const TURF := preload("res://app/soccer/kickoff/kickoff_turf.gdshader")
const NET := preload("res://app/soccer/kickoff/kickoff_net.gdshader")
const FRAME := preload("res://app/soccer/kickoff/kickoff_frame.gdshader")
const BLUE := Color("129aff")
const CORAL := Color("fa485e")
const WHITE := Color("fafaff")

var _stands := Scenery.new()
var _nets: Array[MeshInstance3D] = []


func build(summit: bool, low: bool) -> void:
	_light(summit, low)
	_grass(summit, low)
	var shadow := Batch.new()
	_goals(summit, shadow)
	_stands.build(self, summit, low, shadow)
	shadow.add_to(self, "ContactShadows", Batch.soft_paint())


## The net at the receiving end springs back. The scoring team's fans jump.
func goal(side: int) -> void:
	if side < 0 or side >= _nets.size():
		return
	var back := _nets[side]
	var kick := back.create_tween()
	kick.tween_property(back, "scale:x", 1.14, .09).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	kick.tween_property(back, "scale:x", 1.0, .54).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_stands.goal(side)


func _light(summit: bool, low: bool) -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("404d86") if summit else Color("98cee3")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("b1b8ff") if summit else Color("c3e1ff")
	env.ambient_light_energy = .49
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var world := WorldEnvironment.new()
	world.name = "PitchLight"
	world.environment = env
	add_child(world)
	var key := DirectionalLight3D.new()
	key.name = "Floodlights" if summit else "AfternoonSun"
	key.rotation_degrees = Vector3(-62, 33, 0) if summit else Vector3(-50, -42, 0)
	key.light_color = Color("edf7ff") if summit else Color("fff3db")
	key.light_energy = .97 if RenderingServer.get_current_rendering_method() == "gl_compatibility" else 1.65
	key.shadow_enabled = not low
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	key.directional_shadow_max_distance = 88
	key.shadow_opacity = .62
	key.shadow_blur = 1.25
	add_child(key)


func _grass(summit: bool, low: bool) -> void:
	var noise := FastNoiseLite.new()
	noise.seed = 7263
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX
	noise.frequency = .36
	noise.fractal_octaves = 2
	var image := noise.get_seamless_image(256, 256)
	image.generate_mipmaps()
	var grass := ShaderMaterial.new()
	grass.shader = TURF
	grass.set_shader_parameter("fibres", ImageTexture.create_from_image(image))
	grass.set_shader_parameter("summit", summit)
	grass.set_shader_parameter("shadows", not low)
	grass.set_shader_parameter("deep", Color("146c55") if summit else Color("1a8048"))
	grass.set_shader_parameter("bright", Color("42a764") if summit else Color("63ad42"))
	var field := Batch.new()
	field.quad(Vector3(-24, 0, 15), Vector3(24, 0, 15), Vector3(24, 0, -15), Vector3(-24, 0, -15),
			Color.WHITE, Rect2(-24, -15, 48, 30))
	field.add_to(self, "Turf", grass)


## A tile of braided nylon. Mipmaps keep the threads smooth on a phone.
func _rope() -> ShaderMaterial:
	var tile := Image.create_empty(32, 32, false, Image.FORMAT_RGBA8)
	tile.fill(Color(1, 1, 1, .035))
	for j in 2:
		var col := Color(.94, .98, 1, .91 if j == 0 else .44)
		for edge in [j, 31 - j]:
			tile.fill_rect(Rect2i(edge, 0, 1, 32), col)
			tile.fill_rect(Rect2i(0, edge, 32, 1), col)
	tile.generate_mipmaps()
	var rope := ShaderMaterial.new()
	rope.shader = NET
	rope.set_shader_parameter("rope", ImageTexture.create_from_image(tile))
	return rope


func _goals(summit: bool, shadow: Batch) -> void:
	var frame := Batch.new()
	var offset := Vector3(-.29, 0, -.45) if summit else Vector3(.56, 0, -.62)
	var shade := .27 if summit else .39
	var rope := _rope()
	for s: float in [1.0, -1.0]:
		var color := CORAL if s > 0 else BLUE
		var mouth := Vector3(21 * s, 0, 0)
		var rear := Vector3(1.86 * s, .07, 0)
		var top := Vector3(0, 2.45, 0)
		var hoop := Vector3(1.09 * s, 2.29, 0)
		var end := Vector3(0, 0, 3.3)
		var net := Batch.new()
		_project(shadow, mouth + top + end, mouth + top - end, offset, .38, shade)
		_project(shadow, mouth + hoop + end, mouth + hoop - end, offset, .24, shade * .56)
		shadow.shade(mouth + Vector3(.96 * s, .01, 0), Vector3.RIGHT, 3.35, 9.75, .30)
		shadow.shade(mouth + Vector3(1.86 * s, .01, 0), Vector3.BACK, 6.7, .53, .59, true)
		# Roof, sloping back and the two side panels. All distances on the
		# net are relative to the goal line so a kick stretches the back only.
		net.quad(top - end, top + end, hoop + end, hoop - end, WHITE, Rect2(0, 0, 28, 5))
		net.quad(rear - end, rear + end, hoop + end, hoop - end, WHITE, Rect2(0, 0, 28, 10))
		frame.tube(mouth + top - end, mouth + top + end, .095, WHITE, 10)
		frame.tube(mouth + hoop - end, mouth + hoop + end, .039, WHITE)
		frame.tube(mouth + rear - end, mouth + rear + end, .057, color)
		for v: Vector3 in [end, -end]:
			net.quad(v, v + rear, v + hoop, v + top, WHITE, Rect2(0, 0, 7, 10))
			var post := mouth + v
			_project(shadow, post, post + top, offset, .36, shade)
			_project(shadow, post + top, post + hoop, offset, .21, shade * .61)
			_project(shadow, post + hoop, post + rear, offset, .24, shade * .67)
			shadow.shade(post + Vector3.UP * .01, Vector3.RIGHT, .77, .77, .68)
			shadow.shade(post + Vector3(.95 * s, .01, 0), Vector3.RIGHT, 1.91, .44, .54, true)
			frame.tube(post + Vector3.UP * 2.12, post + Vector3.UP * 2.29, .099, color)
			frame.tube(post + top - v * .035, post + top - v * .117, .101, color, 10)
			frame.tube(post, post + top, .096, WHITE, 10)
			frame.tube(post + top, post + hoop, .047, WHITE)
			frame.tube(post + hoop, post + rear, .046, WHITE)
			frame.tube(post + Vector3.UP * .07, post + rear, .058, color)
			frame.tube(post + Vector3.UP * .09, post + Vector3.UP * .43, .106, color)
			frame.tube(post + Vector3.UP * .49, post + Vector3.UP * .55, .103, color)
			frame.box(post + Vector3.UP * .065, Vector3(.3, .13, .29), Color("263b52"))
			# The collar seals the joint between the upright and crossbar.
			frame.box(post + top, Vector3(.205, .205, .205), WHITE)
			var corner := Vector3(21.22 * s, 0, signf(v.z) * 13.22)
			var flag := corner + Vector3.UP * 1.12
			_project(shadow, corner, flag, offset, .18, shade)
			frame.tube(corner, flag, .033, WHITE)
			frame.tube(corner, corner + Vector3.UP * .12, .09, color)
			var fold := flag + Vector3(.31 * s, -.05, .1)
			var tail := flag + Vector3(.67 * s, -.13, -.09)
			frame.quad(flag, fold, fold - Vector3.UP * .41, flag - Vector3.UP * .41, color)
			frame.quad(fold, flag, flag - Vector3.UP * .41, fold - Vector3.UP * .41, color)
			frame.tri(fold, tail, fold - Vector3.UP * .41, Color("ffcd45"))
			frame.tri(fold, fold - Vector3.UP * .41, tail, Color("ffcd45"))
		var part := net.add_to(self, "EastNet" if s > 0 else "WestNet", rope)
		part.position = mouth
		_nets.append(part)
	var enamel := ShaderMaterial.new()
	enamel.shader = FRAME
	enamel.render_priority = 1
	frame.add_to(self, "Goals", enamel)


## Project the uprights and the roof bars along the light direction. This keeps
## the ground contact visible even when the shadow atlas is disabled on mobile.
func _project(shadow: Batch, a: Vector3, b: Vector3, offset: Vector3, width: float, alpha: float) -> void:
	a += offset * a.y
	b += offset * b.y
	a.y = .011
	b.y = .011
	shadow.shade((a + b) * .5, a.direction_to(b), a.distance_to(b), width, alpha, true)
