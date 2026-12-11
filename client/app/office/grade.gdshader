shader_type spatial;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
render_mode unshaded, blend_mix, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#else
render_mode unshaded, blend_mul, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#endif
// The web office's grade pass: darker corners (vignette) over the whole picture, background included. The web
// runs it before tone mapping, so this is a full-screen quad drawn last in the 3D pass (in linear light, before
// Godot's tone mapping): done after tone mapping, the same vignette darkens the corners about 2.5 times more.
// The HUD is drawn after the 3D pass, so the name pills stay clear. The warm tint is done on the lights instead.
// The Compatibility renderer (the web build) keeps the 3D picture as sRGB values, scaled by 0.25 while glow is on,
// and scales every colour it draws the same way, this quad's too: multiplying by it would darken the whole picture
// about 4 times. There the quad is black, and covers the picture by the alpha that darkens it as much (in sRGB).

uniform float vignette = 0.22;

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

void fragment() {
	float r = length(SCREEN_UV - 0.5);
	float dark = vignette * smoothstep(0.35, 0.85, r);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	ALBEDO = vec3(0.0);
	ALPHA = 1.0 - pow(1.0 - dark, 1.0 / 2.2);
#else
	ALBEDO = vec3(1.0 - dark);
#endif
}
