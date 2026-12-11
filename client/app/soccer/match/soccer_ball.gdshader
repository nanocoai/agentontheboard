// SPDX-License-Identifier: Apache-2.0
// The match ball: white, with dark patches at the twelve corners of an icosahedron (the classic ball's pentagons),
// drawn from the direction on the sphere, so it needs no texture and turns with the ball.
shader_type spatial;

uniform vec3 white : source_color = vec3(0.96, 0.96, 0.94);
uniform vec3 dark : source_color = vec3(0.09, 0.1, 0.12);
uniform float patch = 0.34;

varying vec3 dir;

void vertex() {
	dir = normalize(VERTEX);
}

void fragment() {
	const float P = 1.618034;
	vec3 vs[12] = vec3[](
		vec3(0.0, 1.0, P), vec3(0.0, 1.0, -P), vec3(0.0, -1.0, P), vec3(0.0, -1.0, -P),
		vec3(1.0, P, 0.0), vec3(1.0, -P, 0.0), vec3(-1.0, P, 0.0), vec3(-1.0, -P, 0.0),
		vec3(P, 0.0, 1.0), vec3(P, 0.0, -1.0), vec3(-P, 0.0, 1.0), vec3(-P, 0.0, -1.0));
	vec3 d = normalize(dir);
	float best = -1.0;
	for (int i = 0; i < 12; i++) {
		best = max(best, dot(d, normalize(vs[i])));
	}
	float ang = acos(clamp(best, -1.0, 1.0));
	float aa = max(fwidth(ang), 0.003);
	float k = 1.0 - smoothstep(patch - aa, patch + aa, ang);
	// a faint seam ring round each patch, as the panels' stitching
	float seam = 1.0 - smoothstep(0.0, aa * 1.5, abs(ang - patch * 1.9));
	vec3 col = mix(white, dark, k);
	col *= 1.0 - 0.18 * seam * (1.0 - k);
	ALBEDO = col;
	ROUGHNESS = 0.45;
	SPECULAR = 0.55;
}
