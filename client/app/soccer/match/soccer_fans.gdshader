// SPDX-License-Identifier: Apache-2.0
// The filler crowd in the stands: simple bodies and heads, all of a kind in one draw (a MultiMesh). Each instance's
// colour is its shirt or skin; INSTANCE_CUSTOM.x says whose fan it is (0 home, 1 away), .y its own beat. The fans of a
// side jump when that side scores (cheer_home, cheer_away: 0 to 1, set by the arena).
shader_type spatial;

uniform float cheer_home = 0.0;
uniform float cheer_away = 0.0;
uniform float clock = 0.0;

void vertex() {
	float side = INSTANCE_CUSTOM.x;
	float ph = INSTANCE_CUSTOM.y * 6.2831;
	float c = mix(cheer_home, cheer_away, step(0.5, side));
	float idle = 0.018 * sin(clock * 1.6 + ph);
	float jump = c * (0.22 + 0.16 * INSTANCE_CUSTOM.z) * abs(sin(clock * 6.5 + ph));
	VERTEX.y += idle + jump;
}

void fragment() {
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 0.85;
}
