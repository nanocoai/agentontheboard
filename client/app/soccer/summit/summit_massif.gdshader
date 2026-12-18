// SPDX-License-Identifier: Apache-2.0
// Granite and ice. The snowline varies with elevation, pitch of the rock and
// wind shelter. Haze obscures the feet of the mountains before their summits.
shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled;

uniform float evening;
uniform sampler2D grit : filter_linear_mipmap, repeat_enable;
varying vec3 place;
varying vec3 face_dir;

void vertex() {
	place = VERTEX;
	face_dir = NORMAL;
}

void fragment() {
	vec2 slope = place.xz + vec2(0.5, -0.63) * place.y;
	vec4 fine = texture(grit, slope * vec2(0.026, 0.013));
	vec4 broad = texture(grit, slope * 0.004);
	float grit_height = (broad.g - 0.5) * 31.0 + (fine.b - 0.5) * 14.0 + fine.a * 5.0;
	float snow = smoothstep(35.0, 42.0, place.y + (face_dir.y - 0.81) * 23.0 + grit_height * 0.56);
	float trees = 1.0 - smoothstep(9.0, 31.0, place.y + grit_height * 0.55);
	float sun = clamp(0.78 * dot(face_dir, vec3(-0.8, 0.44, 0.49)) + 0.19, 0.0, 1.0);
	float fleck = 0.87 + 0.06 * fine.a + 0.13 * fine.b + 0.09 * broad.g;
	vec3 cliff = mix(vec3(0.075, 0.145, 0.241), vec3(0.469, 0.458, 0.433), sun);
	vec3 fir = mix(vec3(0.024, 0.098, 0.114), vec3(0.078, 0.24, 0.185), sun);
	vec3 ice = mix(vec3(0.296, 0.546, 0.897), vec3(1.84, 1.7, 1.47), sun);
	vec3 day = mix(mix(cliff, fir, trees), ice, snow);
	vec3 alpine = mix(vec3(0.018, 0.033, 0.094), vec3(0.17, 0.099, 0.22), sun);
	vec3 last_light = mix(vec3(0.121, 0.174, 0.34), vec3(0.746, 0.303, 0.293), sun);
	vec3 dusk = mix(alpine * (1.0 - 0.67 * trees), last_light, snow);
	float haze = 0.53 * smoothstep(34.0, 280.0, length(place.xz))
		* (1.0 - smoothstep(10.0, 58.0, place.y)) + 0.035;
	vec3 sky = mix(vec3(0.474, 0.714, 1.0), vec3(0.21, 0.119, 0.273), evening);
	vec3 col = mix(mix(day, dusk, evening) * fleck, sky, haze);
	float distant = smoothstep(417.0, 420.0, length(place.xz));
	vec3 recede = mix(vec3(0.578, 0.717, 0.89), vec3(0.234, 0.166, 0.346), evening);
	col = mix(col, recede * 0.85 + 0.3 * last_light, distant * 0.88);
	ALBEDO = OUTPUT_IS_SRGB ? sqrt(col) : col;
}
