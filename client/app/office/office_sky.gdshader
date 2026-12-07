shader_type sky;
// The office's sky. Ambient light and reflections come from an HDRI (the web office's environment map) plus a
// hemisphere term (the web's hemisphere light): sky colour above, ground colour below. What the camera sees
// behind the building is a soft vertical gradient: warm beige by day, deep blue in the evening.
// EveningCycle sets every uniform; the defaults are the default pack's day values.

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

vec3 gradient(float y) {
	return y < bg_mid_at ? mix(bg_top, bg_mid, y / bg_mid_at) : mix(bg_mid, bg_bottom, (y - bg_mid_at) / (1.0 - bg_mid_at));
}

void sky() {
	if (AT_CUBEMAP_PASS) {
		vec3 d = normalize(EYEDIR);
		float u = atan(d.x, -d.z) / (2.0 * PI) + 0.5 + hdri_rotation / (2.0 * PI);
		float v = acos(clamp(d.y, -1.0, 1.0)) / PI;
		vec3 hemi = mix(hemi_ground, hemi_sky, d.y * 0.5 + 0.5) * hemi_energy;
		COLOR = texture(hdri, vec2(u, v)).rgb * hdri_energy + hemi;
	} else {
		COLOR = gradient(clamp(SCREEN_UV.y, 0.0, 1.0)) * bg_energy;
	}
}
