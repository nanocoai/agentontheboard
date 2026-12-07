shader_type spatial;
render_mode unshaded, blend_mul, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
// The web office's grade pass: darker corners (vignette) over the whole picture, background included. The web
// runs it before tone mapping, so this is a full-screen quad drawn last in the 3D pass (in linear light, before
// Godot's tone mapping): done after tone mapping, the same vignette darkens the corners about 2.5 times more.
// The HUD is drawn after the 3D pass, so the name pills stay clear. The warm tint is done on the lights instead.

uniform float vignette = 0.22;

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

void fragment() {
	float r = length(SCREEN_UV - 0.5);
	ALBEDO = vec3(1.0 - vignette * smoothstep(0.35, 0.85, r));
}
