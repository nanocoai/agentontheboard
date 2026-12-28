// SPDX-License-Identifier: Apache-2.0
// A tiny studio on a transparent shop viewport. The nearest rounded parts shade
// each other in toy coordinates, independent of the classroom's time of day.
shader_type spatial;
render_mode unshaded, cull_back;

uniform vec4 colour : source_color = vec4(1.0);
uniform float gloss = 0.0;
uniform vec2 glitter = vec2(0.0);
uniform mat4 piece;
uniform vec3 centers[6];
uniform vec3 radii[6];
uniform int contacts = 0;
varying vec3 point;

void vertex() {
	point = (piece * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 n = normalize(NORMAL);
	vec3 key = normalize(vec3(-0.44, 0.62, 0.75));
	float facing = max(0.0, dot(n, key));
	float rim = pow(1.0 - max(0.0, n.z), 3.0);
	float occ = 0.0;
	for (int i = 0; i < 6; i++) {
		if (i >= contacts) { break; }
		vec3 r = radii[i];
		float gap = (length((point - centers[i]) / r) - 1.0) * min(r.x, min(r.y, r.z));
		float near_part = 1.0 - smoothstep(-0.008, min(0.24, 0.82 * max(r.x, r.y)), gap);
		occ = max(occ, near_part * near_part);
	}
	vec3 base = colour.rgb;
	if (OUTPUT_IS_SRGB) { base = pow(base, vec3(2.2)); }
	vec3 half_dir = normalize(key + vec3(0.0, 0.0, 1.0));
	float h = max(0.0, dot(n, half_dir));
	float shine = pow(h, mix(19.0, 120.0, gloss)) * mix(0.12, 0.52, gloss);
	float bounce = max(0.0, dot(n, normalize(vec3(0.28,-0.87,0.38))));
	vec3 lit = base * (mix(vec3(0.43,0.30,0.42), vec3(1.22,1.17,1.14), facing * 0.76 + 0.24 * max(n.y,0.0))
		+ vec3(0.28,0.18,0.12) * bounce + 0.12 * max(n.z,0.0));
	lit += (1.0 - gloss * 0.62) * vec3(0.28,0.21,0.18) * rim * (0.65 + 0.3 * n.y);
	lit += vec3(1.0,0.86,0.83) * shine;
	lit += vec3(0.33,0.27,0.21) * pow(max(0.0,dot(n,normalize(vec3(0.82,0.56,-0.11)))), 9.0);
	lit *= vec3(1.0) - vec3(0.32,0.39,0.33) * occ;
	if (OUTPUT_IS_SRGB) { lit = pow(max(lit, vec3(0.0)), vec3(1.0/2.2)); }
	// Tiny foil flakes stay on the foam when the player rotates it. Drive
	// their glints with the gesture clock, never the scene's global time.
	if (glitter.x > 0.0) {
		vec2 cell = (point.xy + point.z * vec2(0.18, -0.11)) * 10.0;
		float seed = fract(dot(fract(floor(cell) * vec2(0.173, 0.367)), vec2(8.51, 5.45)));
		vec2 q = abs(fract(cell) - vec2(0.26 + 0.4 * seed, 0.72 - 0.38 * seed));
		float flicker = 0.5 + 0.5 * sin(seed * 30.0 + glitter.y * 5.4);
		float fleck = 1.0 - smoothstep(0.055, 0.135, length(q));
		float star = 1.0 - smoothstep(0.055, 0.126, min(q.x, q.y) + 0.31 * max(q.x, q.y));
		vec3 foil = mix(vec3(1.0, 0.71, 0.19), vec3(1.0, 0.99, 0.95), seed);
		lit = mix(lit, foil, glitter.x * max(fleck, star * flicker) * flicker * smoothstep(0.15, 0.49, n.z));
	}
	ALBEDO = lit;
}
