class_name PadelParticles
extends MultiMeshInstance3D
## The padel game's small effects, as the reference game draws them, in 3D: sparks, confetti, rings, dust, steam and
## the flames of a ball on fire. One quad per particle, turned to the camera; all in one draw. Sizes and speeds come
## in court units (PadelView.KX/KY/KZ turn them into metres).

const MAX := 900
enum Kind { SPARK, CONF, RING, DUST, STEAM, FLAME }

const SHADER := """
shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
varying vec4 v_custom;
void vertex() {
	v_custom = INSTANCE_CUSTOM;
	float s = length(MODEL_MATRIX[0].xyz);
	float a = INSTANCE_CUSTOM.y;
	vec2 v = VERTEX.xy;
	if (INSTANCE_CUSTOM.x > 0.5 && INSTANCE_CUSTOM.x < 1.5) { v.y *= 0.5; }
	vec2 r = vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a));
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
	VERTEX = vec3(r * s, 0.0);
}
void fragment() {
	vec2 uv = UV * 2.0 - 1.0;
	float d = length(uv);
	float k = v_custom.x;
	float a = 1.0;
	if (k < 0.5) {
		a = 1.0 - smoothstep(0.55, 1.0, d);
	} else if (k > 1.5) {
		float w = clamp(v_custom.z, 0.02, 0.5);
		a = 1.0 - smoothstep(0.0, 0.06, abs(d - (1.0 - w)) - w);
	}
	if (a <= 0.003) { discard; }
	ALBEDO = COLOR.rgb * v_custom.w;
	ALPHA = COLOR.a * a;
}
"""

var kx := 0.016
var ky := 0.0157
var kz := 0.0206
var _p: Array[Dictionary] = []
var _rng := RandomNumberGenerator.new()
var _shown := 0


func _ready() -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	mm.mesh = q
	mm.instance_count = MAX
	mm.visible_instance_count = 0
	multimesh = mm
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = SHADER
	sm.shader = sh
	material_override = sm
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3(-40, -5, -40), Vector3(80, 40, 80))
	_rng.seed = 7


func clear() -> void:
	_p.clear()
	multimesh.visible_instance_count = 0
	_shown = 0


func count() -> int:
	return _p.size()


func _add(kind: int, pos: Vector3, vel: Vector3, life: float, size: float, colour: Color, extra: Dictionary = {}) -> void:
	if _p.size() >= MAX:
		_p.remove_at(0)
	var d := {"k": kind, "p": pos, "v": vel, "life": life, "age": 0.0, "s": size, "c": colour, "spin": 0.0, "a": 0.0,
		"g": 4.7, "glow": 1.0}
	d.merge(extra, true)
	_p.append(d)


## Sparks at a court point: n of them, flying out at up to `spd` court units a second.
func sparks(at: Vector3, colour: Color, n: int, spd: float) -> void:
	for i in n:
		var dir := Vector3(_rng.randf_range(-1, 1), _rng.randf_range(-0.3, 1.2), _rng.randf_range(-1, 1)).normalized()
		var sp := spd * _rng.randf_range(0.3, 1.0)
		_add(Kind.SPARK, at, Vector3(dir.x * sp * kx, dir.y * sp * ky, dir.z * sp * kz), _rng.randf_range(0.25, 0.5),
			_rng.randf_range(2.0, 4.0) * kx * 1.6, colour, {"glow": 2.2})


## A ring that grows and fades at a court point (`size` court units at its widest).
func ring(at: Vector3, colour: Color, size: float) -> void:
	_add(Kind.RING, at, Vector3.ZERO, 0.45, size * kx, colour, {"g": 0.0, "glow": 1.8})


## Confetti bursting up from a point: n pieces at up to `spd`.
func confetti(at: Vector3, n: int, spd: float) -> void:
	var cols := ["#ffd23f", "#ff6a3d", "#3dd6ff", "#7cf0a7", "#c9b8ff", "#ff7a8a", "#fff36b", "#f4b9a0"]
	for i in n:
		var ang := _rng.randf_range(-0.95 * PI, -0.05 * PI)
		var sp := spd * _rng.randf_range(0.4, 1.0)
		var side := _rng.randf_range(-1, 1)
		var v := Vector3(cos(ang) * sp * kx, -sin(ang) * sp * ky, side * sp * 0.35 * kz)
		_add(Kind.CONF, at, v, _rng.randf_range(2.2, 3.6), _rng.randf_range(5.0, 9.0) * kx * 1.4,
			Color(cols[i % cols.size()]), {"spin": _rng.randf_range(-10, 10), "g": 300.0 * ky, "drag": true})


## A puff of dust at a court point on the ground.
func dust(at: Vector3, n: int) -> void:
	for i in n:
		var v := Vector3(_rng.randf_range(-60, 60) * kx, _rng.randf_range(10, 50) * ky, _rng.randf_range(-40, 40) * kz)
		_add(Kind.DUST, at + Vector3(0, 0.05, 0), v, _rng.randf_range(0.4, 0.8), _rng.randf_range(6.0, 12.0) * kx * 1.5,
			Color(0.86, 0.8, 0.7, 0.55), {"g": 0.0, "grow": 1.6})


## Steam rising from a coffee drinker.
func steam(at: Vector3, n: int) -> void:
	for i in n:
		var v := Vector3(_rng.randf_range(-12, 12) * kx, _rng.randf_range(40, 80) * ky, _rng.randf_range(-8, 8) * kz)
		_add(Kind.STEAM, at + Vector3(_rng.randf_range(-0.1, 0.1), 1.5, 0), v, _rng.randf_range(0.6, 1.1),
			_rng.randf_range(6.0, 10.0) * kx * 1.6, Color(1, 1, 1, 0.6), {"g": 0.0, "grow": 1.5})


## Two flames behind a ball on fire (each step), drifting up.
func flames(at: Vector3, vel_court: Vector3) -> void:
	var cols := [Color("ffd23f"), Color("ff8a2a"), Color("ff5a36")]
	for i in 2:
		var p := at + Vector3(_rng.randf_range(-4, 4) * kx, _rng.randf_range(-3, 3) * ky, _rng.randf_range(-3, 3) * kz)
		var v := Vector3((_rng.randf_range(-25, 25) - 0.08 * vel_court.x) * kx, _rng.randf_range(40, 90) * ky,
			(-0.08 * vel_court.y) * kz)
		_add(Kind.FLAME, p, v, _rng.randf_range(0.25, 0.45), _rng.randf_range(4.0, 8.0) * kx * 1.5,
			cols[_rng.randi() % 3], {"g": 0.0, "glow": 2.6})


func _process(delta: float) -> void:
	var i := 0
	while i < _p.size():
		var d: Dictionary = _p[i]
		d.age = float(d.age) + delta
		if float(d.age) >= float(d.life):
			_p.remove_at(i)
			continue
		var v: Vector3 = d.v
		v.y -= float(d.g) * delta
		if d.has("drag"):
			v.x *= pow(0.4, delta)
			v.z *= pow(0.4, delta)
			v.y = maxf(v.y, -160.0 * ky)
		d.v = v
		var p: Vector3 = d.p + v * delta
		if p.y < 0.01 and int(d.k) == Kind.CONF:
			p.y = 0.01
			d.v = Vector3.ZERO
		d.p = p
		d.a = float(d.a) + float(d.spin) * delta
		i += 1
	var mm := multimesh
	var n := mini(_p.size(), MAX)
	for j in n:
		var d: Dictionary = _p[j]
		var k := float(d.age) / float(d.life)
		var a := 1.0 - k
		var s := float(d.s)
		var col: Color = d.c
		var alpha := col.a
		match int(d.k):
			Kind.RING:
				s = s * (0.3 + 0.9 * k) * 2.0
				alpha *= a
			Kind.CONF:
				alpha *= minf(1.0, 2.0 * a)
			Kind.DUST, Kind.STEAM:
				s *= 1.0 + float(d.get("grow", 1.0)) * k
				alpha *= a
			Kind.FLAME:
				s *= a
				alpha *= minf(1.0, a * 1.5)
			_:
				alpha *= a
		mm.set_instance_transform(j, Transform3D(Basis().scaled(Vector3(s, s, s)), d.p))
		mm.set_instance_color(j, Color(col.r, col.g, col.b, alpha))
		var shape := 1.0 if int(d.k) == Kind.CONF else 2.0 if int(d.k) == Kind.RING else 0.0
		mm.set_instance_custom_data(j, Color(shape, float(d.a), (5.0 * a + 1.0) / 40.0 if shape == 2.0 else 0.0, float(d.glow)))
	if n != _shown:
		mm.visible_instance_count = n
		_shown = n
