shader_type sky;
// The office's sky. Ambient light and reflections come from an HDRI (the web office's environment map) plus a
// hemisphere term (the web's hemisphere light): sky colour above, ground colour below. What the camera sees
// behind the building is a soft vertical gradient: warm beige by day, deep blue in the evening.
// EveningCycle sets every uniform; the defaults are the default pack's day values.
// The Compatibility renderer (the web build) differs in three ways: SCREEN_UV is in pixels (EveningCycle sets
// screen_px, the 3D view's size), colour uniforms arrive as written (sRGB), and it reads COLOR as sRGB. So there the
// colours are made linear, mixed as on the other renderers, and written back as sRGB.

uniform sampler2D hdri : source_color, filter_linear, repeat_enable;
uniform float hdri_energy = 0.5;
uniform float hdri_rotation = 0.6;
uniform vec3 hemi_sky : source_color = vec3(0.875, 0.902, 0.933);
uniform vec3 hemi_ground : source_color = vec3(0.416, 0.29, 0.188);
uniform float hemi_energy = 0.143;
uniform vec3 bg_top : source_color = vec3(0.965, 0.902, 0.812);
uniform vec3 bg_mid : source_color = vec3(0.925, 0.824, 0.698);
uniform vec3 bg_bottom : source_color = vec3(0.847, 0.706, 0.561);
uniform float bg_mid_at = 0.55;
uniform float bg_energy = 1.0;

#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
uniform vec2 screen_px = vec2(1.0);

vec3 lin(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

vec3 enc(vec3 c) {
	return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
#else
const vec2 screen_px = vec2(1.0);

vec3 lin(vec3 c) {
	return c;
}

vec3 enc(vec3 c) {
	return c;
}
#endif

vec3 gradient(float y) {
	if (y < bg_mid_at) {
		return mix(lin(bg_top), lin(bg_mid), y / bg_mid_at);
	}
	return mix(lin(bg_mid), lin(bg_bottom), (y - bg_mid_at) / (1.0 - bg_mid_at));
}

void sky() {
	if (AT_CUBEMAP_PASS) {
		vec3 d = normalize(EYEDIR);
		float u = atan(d.x, -d.z) / (2.0 * PI) + 0.5 + hdri_rotation / (2.0 * PI);
		float v = acos(clamp(d.y, -1.0, 1.0)) / PI;
		vec3 hemi = mix(lin(hemi_ground), lin(hemi_sky), d.y * 0.5 + 0.5) * hemi_energy;
		COLOR = enc(texture(hdri, vec2(u, v)).rgb * hdri_energy + hemi);
	} else {
		COLOR = enc(gradient(clamp(SCREEN_UV.y / screen_px.y, 0.0, 1.0)) * bg_energy);
	}
}
