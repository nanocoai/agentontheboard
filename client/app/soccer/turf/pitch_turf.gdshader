// SPDX-License-Identifier: Apache-2.0
// The pitch's turf (docs/pitch-turf.md): a well-kept pitch as television shows it, drawn on the soccer club's pitch
// (PitchTurf puts it on the ground's pitch faces) and on the stand-in ground. CC0 grass sampled twice (turned, two
// sizes) under large colour patches, so it never repeats; mowing stripes from grass that leans two ways (its tone,
// gloss and normal change with the band and with where the camera is), or a check pattern; wear in the goalmouths, at
// the centre and outside the touchlines; chalk lines with a soft edge and a grain, from the match area's sizes; a
// detail normal close to the camera; a soft sheen under the floodlights in the evening. The blades that stand on it
// near the camera are pitch_turf_blades.gdshader.
shader_type spatial;
render_mode cull_back;

#include "res://app/soccer/turf/pitch_turf.gdshaderinc"

uniform vec2 pitch_centre = vec2(0.0);   // the centre spot in the mesh's frame (x, z)
uniform float pitch_yaw = 0.0;           // the pitch's turn about +Y in the mesh's frame (radians)
// How far this material lowers its faces (m, the mesh's frame): 0 for the grass. The stadium draws its lines as faces
// just above the grass (tools/build_stadium.gd) and the turf draws the chalk itself, so the lines' faces get a copy of
// this material that lowers them under the grass (PitchTurf.LINE_SINK), whatever their height and the grass's.
uniform float sink = 0.0;
uniform float detail = 1.0;              // the detail normal near the camera (0: off)
uniform float detail_far = 10.0;         // where it has faded out (m from the camera)
uniform float normal_depth = 0.9;

varying vec2 v_p;
varying vec3 v_world;

void vertex() {
	VERTEX.y -= sink;
	vec2 d = VERTEX.xz - pitch_centre;
	float c = cos(pitch_yaw);
	float s = sin(pitch_yaw);
	v_p = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = v_p;
	float px = max(length(fwidth(p)), 1e-5);   // metres a pixel covers here
	vec4 na = texture(noise_tex, p / 41.0);
	vec4 nb = texture(noise_tex, p / 12.0 + vec2(0.31, 0.77));
	vec3 orh;
	vec2 nrm;
	vec3 col = turf_grass(p, na, nb, orh, nrm);
	float rough = mix(0.55, 1.0, orh.g);

	// the pitch's axes in the world, and the way to the camera in the pitch's frame
	vec3 mx = normalize(MODEL_MATRIX[0].xyz);
	vec3 mz = normalize(MODEL_MATRIX[2].xyz);
	float c = cos(pitch_yaw);
	float s = sin(pitch_yaw);
	vec3 px_w = mx * c - mz * s;
	vec3 py_w = mx * s + mz * c;
	vec3 to_cam = CAMERA_POSITION_WORLD - v_world;
	float dist = length(to_cam);
	vec2 tc = vec2(dot(to_cam, px_w), dot(to_cam, py_w)) / max(dist, 1e-4);
	float tone;
	vec2 lean = turf_lean(p, px, tone);
	float look = turf_look(lean, tc);

	float w = turf_wear(p, nb.b);
	float mow = 1.0 - w;
	col *= 1.0 + (stripe_view * look + stripe_tone * tone) * mow;
	rough -= stripe_rough * look * mow;

	// close to the camera: a finer normal for the blades
	if (!lite) {
		float near = detail * (1.0 - smoothstep(detail_far * 0.4, detail_far, dist));
		if (near > 0.001) {
			vec2 dn = texture(normal_tex, turf_rot(p, 1.13) / (tile_m * 0.23)).xy * 2.0 - 1.0;
			nrm += turf_rot(vec2(dn.x, -dn.y), -1.13) * 0.7 * near;
		}
	}

	// worn: drier and paler, the soil between the short blades, flatter
	float hgt = orh.b;
	float bare = smoothstep(0.5, 0.8, w - hgt * 0.5 + 0.13);
	vec3 dry = vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(1.35, 1.15, 0.62);
	col = mix(col, dry, w * 0.6);
	col = mix(col, soil * mix(0.78, 1.18, nb.a), bare);
	rough = mix(rough, 0.96, bare);
	nrm *= 1.0 - 0.6 * bare;

	// the chalk: a soft edge, its grain, thinner where the grass shows through and where it is worn
	float d = turf_marks(p);
	float cover = turf_cover(d, line_w * 0.5, max(px, chalk_soft));
	float grain = texture(noise_tex, p / 0.9 + vec2(0.13, 0.57)).a;
	cover *= mix(1.0, smoothstep(0.05, 0.6, hgt + 0.25 + grain * 0.3), 1.0 - smoothstep(0.004, 0.02, px));
	cover *= mix(0.84, 1.0, grain) * (1.0 - 0.35 * w);
	col = mix(col, chalk * (1.0 + 0.06 * evening), cover);
	rough = mix(rough, 0.82, cover);
	nrm *= 1.0 - 0.7 * cover;

	// the normal: the blades', and the band's lean (the tops of blades that lean one way face the other way a little)
	vec2 n2 = nrm * normal_depth - lean * lean_tilt * mow * (1.0 - cover);
	vec3 n_t = normalize(vec3(n2.x, 1.0, n2.y));
	vec3 up = normalize(MODEL_MATRIX[1].xyz);
	vec3 n_w = normalize(px_w * n_t.x + up * n_t.y + py_w * n_t.z);
	NORMAL = normalize((VIEW_MATRIX * vec4(n_w, 0.0)).xyz);

	ALBEDO = col;
	// the evening's sheen, a soft one: the moonlight and four floodlights all shine in it, and more of it is a pale veil
	ROUGHNESS = clamp(rough * mix(1.0, 0.92, evening), 0.3, 1.0);
	SPECULAR = mix(0.32, 0.38, evening);
	AO = mix(1.0, orh.r, 0.75);
	AO_LIGHT_AFFECT = 0.2;
	RIM = 0.05 * evening;
	RIM_TINT = 0.55;
	EMISSION = chalk * cover * evening * 0.05;
}
