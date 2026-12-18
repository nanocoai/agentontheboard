// SPDX-License-Identifier: Apache-2.0
// A knot and two fine cords at each intersection. Filter each axis separately
// when foreshortened. The four sides share a single material and impact point.
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

uniform vec3 hit;
uniform float stretch;
uniform float evening;

void vertex() {
	vec3 q = VERTEX - hit;
	float fixed_edge = smoothstep(0.0, 0.27, 1.26 - abs(VERTEX.z))
		* smoothstep(0.0, 0.18, VERTEX.y) * smoothstep(0.0, 0.2, abs(VERTEX.x) - 14.95);
	VERTEX.x += sign(VERTEX.x) * stretch * fixed_edge * exp(-dot(q, q) * 2.4);
}

void fragment() {
	vec2 grid = UV / 0.118;
	vec2 cord = abs(fract(grid + 0.5) - 0.5);
	vec2 aa = clamp(fwidth(grid) * 0.65, vec2(0.008), vec2(0.5));
	vec2 strands = 1.0 - smoothstep(vec2(0.041) - aa, vec2(0.041) + aa, cord);
	float knot = 1.0 - smoothstep(0.0, 0.098, length(cord));
	float mask = max(max(strands.x, strands.y), knot);
	if (mask < 0.025) {
		discard;
	}
	ALPHA = mask * 0.79;
	ALBEDO = vec3(0.78, 0.91, 0.95);
	EMISSION = vec3(0.076, 0.139, 0.15) * (0.32 + evening);
	ROUGHNESS = 0.55;
}
