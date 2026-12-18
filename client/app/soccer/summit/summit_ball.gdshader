// SPDX-License-Identifier: Apache-2.0
// The twelve pentagons and twenty hexagons of a stitched match ball. A scaled
// dot product with the dual of an icosahedron gives the hex centres. Small seams
// disappear at match distance, keeping the black/white silhouette easy to read.
shader_type spatial;

varying vec3 axis;

void vertex() {
	axis = normalize(VERTEX);
}

void fragment() {
	const float P = 1.61803399;
	const float Q = 0.61803399;
	vec3 d = abs(normalize(axis));
	vec3 a = (d.xyz + P * d.yzx) * 0.5257311;
	float pent = max(a.x, max(a.y, a.z));
	vec3 b = (P * d.xyz + Q * d.yzx) * 0.5925;
	float c = (d.x + d.y + d.z) * 0.5925;
	float hex = max(c, max(b.x, max(b.y, b.z)));
	float delta = pent - hex;
	float aa = max(fwidth(delta), 0.0021);
	float patch = smoothstep(-aa, aa, delta);
	float detail = 1.0 - smoothstep(0.007, 0.045, aa);
	float seam = 1.0 - smoothstep(0.0, 0.006 + aa, min(abs(delta), abs(hex - c) + abs(2.0 * hex - c - max(b.x, max(b.y,b.z)))));
	float trim = smoothstep(0.005, 0.011 + aa, delta) * (1.0 - smoothstep(0.016, 0.022 + aa, delta));
	vec3 ivory = vec3(1.0, 0.984, 0.931);
	vec3 panel = mix(ivory, vec3(0.0035, 0.011, 0.029), patch);
	panel = mix(panel, vec3(1.0, 0.527, 0.077), detail * trim);
	ALBEDO = panel * (1.0 - detail * seam * 0.36);
	EMISSION = panel * 0.18;
	ROUGHNESS = 0.384 + 0.23 * seam;
	SPECULAR = 0.43;
}
