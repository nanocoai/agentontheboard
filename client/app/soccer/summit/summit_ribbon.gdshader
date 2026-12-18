// SPDX-License-Identifier: Apache-2.0
// Vector crest and a six-letter athletic wordmark. Repeats close exactly at
// the ends of each board. Scoring swaps the turquoise for the scorer's colours.
shader_type spatial;
render_mode unshaded;

uniform float evening;
uniform float cheer;
uniform float motion = 1.0;
uniform vec3 goal_colour : source_color = vec3(1.0, 0.52, 0.13);

float bar(vec2 p, float w, float h) {
	vec2 q = abs(p) - vec2(w, h);
	return max(q.x, q.y);
}

float word(vec2 p) {
	// Local cap height 1, origin at top left.
	p.x += 0.13 * (p.y - 0.5);
	float s = bar(p - vec2(0.334, 0.5), 0.33, 0.5);
	s = max(s, -bar(p - vec2(0.55, 0.3), 0.33, 0.095));
	s = max(s, -bar(p - vec2(0.13, 0.696), 0.32, 0.095));
	p.x -= 0.79;
	float u = bar(p - vec2(0.35, 0.5), 0.35, 0.5);
	u = max(u, -bar(p - vec2(0.35, 0.33), 0.13, 0.45));
	p.x -= 0.84;
	vec2 m = p;
	if (m.x > 0.91) {
		m.x -= 0.98;
	}
	m.x = abs(m.x - 0.42);
	float ms = min(bar(m - vec2(0.32, 0.5), 0.1, 0.5),
		max(abs(m.x + m.y * 0.5 - 0.296) - 0.116, m.y - 0.79));
	ms = max(ms, -m.y);
	p.x -= 1.96;
	float i = bar(p - vec2(0.115, 0.5), 0.115, 0.5);
	float t = min(bar(p - vec2(0.71, 0.114), 0.342, 0.114), bar(p - vec2(0.71, 0.5), 0.117, 0.5));
	return min(min(min(s, u), ms), min(i, t));
}

void fragment() {
	vec2 p = vec2(fract(UV.x) * 6.0, UV.y);
	float px = max(fwidth(UV.x * 6.0), fwidth(UV.y));
	float t = TIME * motion;
	float brand = (1.0 - step(0.5, mod(floor(UV.x), 4.0))) * (1.0 - step(0.96, COLOR.r));
	float d = word((p - vec2(1.91, 0.223)) / 0.554);
	float letters = 1.0 - smoothstep(-px, px, d);
	vec2 a = p - vec2(1.3, 0.04);
	float outline = max(abs(abs(a.x) - 0.67 * (a.y - 0.081)) - 0.078, max(0.08 - a.y, a.y - 0.82));
	float lower = max(abs(a.x + 0.15) - 0.64 * (a.y - 0.48), a.y - 0.82);
	float logo = 1.0 - smoothstep(-px, px, min(outline, lower));
	float skew = p.x + 0.63 * p.y;
	float blade = 1.0 - smoothstep(0.0, 0.055 + px, abs(fract(skew * 3.1) - 0.42) - 0.20);
	blade *= smoothstep(4.98, 5.28, skew) * (1.0 - smoothstep(5.85, 6.0, skew));
	float gleam = pow(max(0.0, cos((p.x - t * 0.86) * 1.0472 + p.y * 0.42)), 13.0);
	vec3 accent = mix(vec3(0.027, 0.841, 0.932), goal_colour * 1.57 + 0.08, cheer);
	vec3 panel = mix(vec3(0.006, 0.019, 0.084), vec3(0.014, 0.096, 0.21), p.y);
	panel += gleam * accent * 0.07 + cheer * accent * 0.22;
	panel = mix(panel, accent, max(logo, blade * (0.42 + 0.58 * gleam)));
	panel = mix(panel, vec3(1.0, 0.82, 0.46), (1.0 - smoothstep(0.073, 0.091 + px, length(a - vec2(0.321, 0.205)))));
	panel = mix(panel, vec3(0.932, 0.963, 1.0), letters);
	// Quieter panels between words repeat the broken ridgeline, without
	// letters directly behind the goalkeeper.
	float u = p.x / 6.0;
	float crest = 0.19 + 0.58 * abs(fract(u * 3.0 + t * 0.045) * 2.0 - 1.0);
	float glint = 1.0 - smoothstep(0.0, 0.055 + px, abs(p.y - crest));
	float relief = smoothstep(crest, crest + 0.7, p.y);
	vec3 calm = mix(vec3(0.005, 0.025, 0.078), vec3(0.02, 0.109, 0.226), relief);
	calm += accent * (0.094 + cheer * 0.46) * (glint + 0.46 * gleam + relief * 0.26);
	panel = mix(calm, panel, brand);
	panel *= 0.95 + 0.36 * evening + cheer * 0.27;
	ALBEDO = OUTPUT_IS_SRGB ? sqrt(panel) : panel;
}
