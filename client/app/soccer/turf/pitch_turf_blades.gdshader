// SPDX-License-Identifier: Apache-2.0
// The turf's blades near the camera (docs/pitch-turf.md), on computers: thin layers over the ground (shells) that cut
// tufts of grass out of the air, so up close the grass stands up, leans with the mowing and hides the soles of the
// boots and the bottom of the ball. The tufts are a little bigger than real blades, so they stay a few pixels wide in
// the views that show them. The mesh is a stack of flat squares at heights 0 to 1 (PitchTurf keeps it in the pitch's
// frame, its middle where the camera looks: `focus`); a layer shows only where a blade is a few pixels tall on the
// screen and fades out toward the square's edge. Its colour is the ground's (pitch_turf.gdshaderinc).
shader_type spatial;
render_mode cull_disabled;

#include "res://app/soccer/turf/pitch_turf.gdshaderinc"

uniform vec2 focus = vec2(0.0);       // the square's middle in the pitch's frame (where PitchTurf puts the mesh)
uniform float patch_r = 7.0;          // the square's half size (m)
uniform float blade_h = 0.03;         // the tallest tufts (m)
uniform float tuft = 0.011;           // the tufts' spacing (m)
uniform float lean_reach = 0.6;       // how far a tuft's tip leans with the mowing (in spacings)
uniform float min_px = 3.0;           // tufts shorter than this on the screen (pixels) do not show

varying vec2 v_p;
varying vec3 v_world;
varying float v_k;

void vertex() {
	v_k = VERTEX.y;
	VERTEX.y = v_k * blade_h;
	v_p = VERTEX.xz + focus;
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

vec2 turf_hash22(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.xx + q.yz) * q.zy);
}

// How far p (in spacings) is inside the nearest tuft at height k (0 to 1), in spacings: > 0 inside. Each cell has one
// tuft, a cone of its own height leaning `lean`, its middle somewhere in the cell.
float turf_tufts(vec2 g, float k, vec2 lean) {
	vec2 i = floor(g);
	vec2 f = g - i;
	float best = -1.0;
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 c = vec2(float(x), float(y));
			vec2 r = turf_hash22(i + c);
			float h = 0.35 + 0.65 * fract(r.x * 7.13 + r.y * 3.71);   // the tuft's height
			if (k <= h) {
				vec2 mid = c + 0.15 + 0.7 * r + lean * lean_reach * k * k;
				float rad = 0.62 * (1.0 - k / h) + 0.06;
				best = max(best, rad - length(mid - f));
			}
		}
	}
	return best;
}

void fragment() {
	vec2 p = v_p;
	vec3 to_cam = CAMERA_POSITION_WORLD - v_world;
	float dist = max(length(to_cam), 1e-4);
	vec3 up = normalize(MODEL_MATRIX[1].xyz);
	// a tuft's height on the screen: the pixel's size across the view (the smaller footprint) against its height
	float across = max(min(length(dFdx(p)), length(dFdy(p))), 1e-5);
	float blade_px = blade_h * length(cross(to_cam / dist, up)) / across;
	vec2 e = abs(p - focus) / patch_r;
	float show = smoothstep(min_px, min_px * 1.6, blade_px) * (1.0 - smoothstep(0.6, 1.0, max(e.x, e.y)));
	vec2 lim = pitch_size * 0.5 + vec2(run_off);
	show *= step(abs(p.x), lim.x) * step(abs(p.y), lim.y);
	if (show < 0.02) {
		discard;
	}
	float px = max(length(fwidth(p)), 1e-5);
	float tone;
	vec2 lean = turf_lean(p, px, tone);
	vec4 na = texture(noise_tex, p / 41.0);
	vec4 nb = texture(noise_tex, p / 12.0 + vec2(0.31, 0.77));
	float w = turf_wear(p, nb.b);
	// where the patch fades and where the turf is worn, the tufts are shorter: the layers from the top go first
	float k = v_k / max(0.05, show * (1.0 - 0.6 * w));
	if (k > 1.0 || turf_tufts(p / tuft, k, lean) < 0.0) {
		discard;
	}
	vec3 orh;
	vec2 nrm;
	vec3 col = turf_grass(p, na, nb, orh, nrm);
	vec3 mx = normalize(MODEL_MATRIX[0].xyz);
	vec3 mz = normalize(MODEL_MATRIX[2].xyz);
	vec2 tc = vec2(dot(to_cam, mx), dot(to_cam, mz)) / dist;
	float look = turf_look(lean, tc);
	col *= 1.0 + (stripe_view * look + stripe_tone * tone) * (1.0 - w);
	col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(1.35, 1.15, 0.62), w * 0.6);
	// the chalk is on the tufts too
	float cover = turf_cover(turf_marks(p), line_w * 0.5, max(px, chalk_soft));
	col = mix(col, chalk * (1.0 + 0.06 * evening), cover * 0.85);
	// a tuft is a little darker low down and catches the light at its tip
	col *= mix(0.82, 1.08, v_k);
	vec2 n2 = nrm * 0.4 - lean * 0.3;
	vec3 n_w = normalize(mx * n2.x + up + mz * n2.y);
	NORMAL = normalize((VIEW_MATRIX * vec4(n_w, 0.0)).xyz);
	ALBEDO = col;
	ROUGHNESS = clamp(mix(0.55, 1.0, orh.g) * mix(1.0, 0.92, evening) - stripe_rough * look, 0.3, 1.0);
	SPECULAR = mix(0.32, 0.38, evening);
	RIM = 0.05 * evening;
	RIM_TINT = 0.55;
	AO = mix(0.75, 1.0, v_k);
}
