// SPDX-License-Identifier: Apache-2.0
// A luminous display over player-bot's tinted glass. OfficeCharacter still drives
// the eyes, blinks, lip sync and expression fades. The 4 tiles of each expression
// are open, blink, talk1 and talk2 in the athletes pack's face.json.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never;

uniform sampler2D atlas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform vec2 grid = vec2(8.0, 5.0);
uniform float split_v = 0.55;
uniform float upper_from;
uniform float upper_to;
uniform float upper_mix;
uniform float lower_from;
uniform float lower_to;
uniform float lower_mix;
uniform vec3 light : source_color = vec3(0.19, 0.98, 1.0);

vec4 tile(float i, vec2 p) {
	vec2 offset = vec2(mod(i, grid.x), floor(i / grid.x));
	return texture(atlas, (offset + clamp(p, vec2(0.001), vec2(0.999))) / grid);
}

void vertex() {
	// Clear the convex glass even between samples of the face's finer grid.
	VERTEX.z += 0.0042;
}

float disk(vec2 p, float radius, float aa) {
	return 1.0 - smoothstep(radius - aa, radius + aa, length(p));
}

vec4 eyes(float i, vec2 uv, float aa) {
	int mood = int(floor(i * 0.25));
	bool blink = mod(i, 4.0) == 1.0 || (mood == 4 && uv.x < 0.5) || mood == 8;
	vec2 q = vec2(abs(uv.x - 0.5) - 0.239, uv.y - 0.355);
	float brow = mood == 0 || mood == 6 ? -0.45 : 0.12;
	float line = q.y + 0.236 - q.x * brow - 1.05 * q.x * q.x;
	float arch = disk(vec2(max(0.0, abs(q.x) - 0.087), line), 0.018, aa);
	vec3 ink = mix(vec3(0.13, 0.93, 1.0), light, 0.41);
	if (blink || mood == 2 || mood == 7) {
		float arc = blink ? 0.29 : 0.95;
		float y = q.y - (3.9 * q.x * q.x - 0.023) * arc;
		float lid = disk(vec2(max(0.0, abs(q.x) - 0.079), y), 0.028, aa);
		return vec4(ink * 1.3, max(arch * 0.74, lid));
	}
	vec2 v = vec2(q.x, q.y * 0.8);
	float r = mood == 5 ? 0.146 : 0.127;
	float outer = disk(v, r, aa);
	float pupil = disk(v - vec2(0.0, -0.012), r * 0.67, aa);
	vec3 tint = mix(ink, vec3(0.86, 1.0, 1.0), smoothstep(0.0, r, v.y));
	tint = mix(tint, vec3(0.005, 0.032, 0.095), pupil);
	float glints = disk(v - vec2(-0.044, -0.054), 0.035, aa)
		+ disk(v - vec2(0.039, 0.027), 0.014, aa);
	tint = mix(tint, vec3(1.42), min(glints, 1.0));
	return vec4(mix(ink, tint, outer), max(arch * 0.72, outer));
}

void fragment() {
	float aa = clamp(0.49 * length(fwidth(UV)), 0.003, 0.072);
	vec4 iris = mix(eyes(upper_from, UV, aa), eyes(upper_to, UV, aa), upper_mix);
	vec4 lips = mix(tile(lower_from, UV), tile(lower_to, UV), lower_mix);
	float mouth = smoothstep(split_v - 0.008, split_v + 0.036, UV.y) * lips.a;
	vec2 blush = vec2(abs(UV.x - 0.5) - 0.315, (UV.y - 0.603) * 1.8);
	float cheek = 0.9 * (1.0 - smoothstep(0.039, 0.096, length(blush)));
	float pink = clamp(lips.r * 5.8 - lips.g * 6.8, 0.0, 1.0);
	vec3 smile = mix(vec3(0.69, 0.942, 1.0), vec3(1.0, 0.183, 0.241), pink);
	vec3 col = mix(mix(iris.rgb, vec3(1.0, 0.16, 0.235), cheek), smile, mouth);
	ALBEDO = OUTPUT_IS_SRGB ? sqrt(col) : col;
	ALPHA = max(cheek, max(iris.a, mouth));
}
