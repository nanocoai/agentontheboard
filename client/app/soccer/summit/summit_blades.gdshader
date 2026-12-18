// SPDX-License-Identifier: Apache-2.0
// Short, combed stadium grass. Reuse PitchTurf's ten-layer patch, but blend its
// coverage over the lit ground in a single colour pass. This avoids speckles
// where the depth pass and colour pass disagree at the tips under floodlights.
shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_never;

#include "res://app/soccer/turf/pitch_turf.gdshaderinc"

uniform vec2 focus;
uniform float patch_r = 7.0;
uniform float blade_h = 0.03;
uniform float min_px = 3.0;
varying vec2 local;
varying vec3 world;
varying float tip;

void vertex() {
	tip = VERTEX.y;
	VERTEX.y = tip * blade_h;
	local = VERTEX.xz + focus;
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = local;
	vec3 to_camera = normalize(CAMERA_POSITION_WORLD - world);
	vec3 up = normalize(MODEL_MATRIX[1].xyz);
	float pixel = max(1e-5, min(length(dFdx(p)), length(dFdy(p))));
	float height = blade_h * length(cross(to_camera, up)) / pixel;
	vec2 edge = abs(p - focus) / patch_r;
	float fade = smoothstep(min_px, 1.6 * min_px, height) * (1.0 - smoothstep(0.56, 1.0, max(edge.x, edge.y)));
	vec2 run = pitch_size * 0.5 + vec2(run_off);
	float px = max(1e-5, length(fwidth(p)));
	float tone;
	vec2 lean = turf_lean(p, px, tone);
	// The same grain, shifted on each layer toward the mowing direction. Spacing
	// and height are independent so blades of different lengths break the edge.
	vec2 tract = p - lean * (0.009 * tip * tip);
	float grain = texture(noise_tex, tract / 2.8).a;
	float cover = smoothstep(0.35 * tip + 0.18, 0.83 * tip + 0.19, grain);
	float mask = 1.0 - smoothstep(fade * 0.7, fade + 0.008, tip);
	if (mask * cover < 0.06 || any(greaterThan(abs(p), run))) {
		discard;
	}
	vec4 na = texture(noise_tex, p / 41.0);
	vec4 nb = texture(noise_tex, p / 12.0 + vec2(0.31, 0.77));
	vec3 orh;
	vec2 nrm;
	vec3 col = turf_grass(p, na, nb, orh, nrm);
	vec3 mx = normalize(MODEL_MATRIX[0].xyz);
	vec3 mz = normalize(MODEL_MATRIX[2].xyz);
	float lean_view = turf_look(lean, vec2(dot(to_camera, mx), dot(to_camera, mz)));
	float worn = turf_wear(p, nb.b);
	col *= 1.0 + (stripe_view * lean_view + stripe_tone * tone) * (1.0 - worn);
	float stripe = turf_cover(turf_marks(p), line_w * 0.5, max(px, chalk_soft));
	col = mix(col, chalk, stripe);
	vec2 n = nrm * 0.52 - lean * 0.154;
	NORMAL = normalize((VIEW_MATRIX * vec4(up + n.x * mx + n.y * mz, 0.0)).xyz);
	ALBEDO = col * mix(0.83, 1.12, tip);
	ALPHA = (1.0 - 0.63 * worn) * mask * cover * 0.51;
	ROUGHNESS = 0.84;
	SPECULAR = 0.24;
}
