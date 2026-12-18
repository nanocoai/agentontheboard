// SPDX-License-Identifier: Apache-2.0
// Alpine club pennants above the galleries. UV.x is zero at the mast.
shader_type spatial;
render_mode cull_disabled;

uniform vec3 home : source_color = vec3(0.94, 0.19, 0.24);
uniform vec3 away : source_color = vec3(0.16, 0.49, 0.99);
uniform float evening;
uniform float motion = 1.0;

varying float fold;

void vertex() {
	float t = TIME * motion * 2.9;
	float phase = (VERTEX.x * 0.36 + VERTEX.z * 0.12) + UV.x * 6.283 - t;
	float wave = sin(phase) + 0.23 * sin(phase * 1.62);
	VERTEX += NORMAL * 0.21 * UV.x * wave;
	VERTEX.y += UV.x * (0.093 * sin(phase * 0.64) - 0.055);
	fold = 0.87 + 0.18 * cos(phase);
}

void fragment() {
	vec2 p = UV - vec2(0.515, 0.46);
	p.x *= 1.85;
	float chevron = abs(abs(p.x) - 0.68 * (p.y + 0.24)) - 0.073;
	float mark = 1.0 - smoothstep(0.0, 0.061, max(chevron, p.y - 0.241));
	float hem = step(0.424, abs(UV.y - 0.5));
	vec3 col = mix(home, away, COLOR.b);
	vec3 fabric = mix(col, vec3(1.0, 0.925, 0.701), max(mark, hem)) * fold;
	ALBEDO = fabric;
	EMISSION = fabric * (0.065 + evening * 0.19);
	ROUGHNESS = 0.86;
}
