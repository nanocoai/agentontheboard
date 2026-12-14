// SPDX-License-Identifier: Apache-2.0
// The pitch's turf (docs/pitch-turf.md), shared by the ground (pitch_turf.gdshader) and the blades near the camera
// (pitch_turf_blades.gdshader): the grass, the mowing stripes, the wear and the chalk lines, all worked out in the
// pitch's own frame: metres, the centre spot at 0, x along the length toward goal B, y across it toward the near
// touchline (+Z of the layout, the main camera's side).

// --- the pitch: the layout's match area (spec/docs/packs.md, "The soccer ground layout") ---
uniform vec2 pitch_size = vec2(30.0, 20.0);   // length and width between the lines' outer edges
uniform float run_off = 1.5;                   // the turf beyond the lines
uniform float line_w = 0.1;
uniform float circle_r = 3.0;                  // the centre circle's (and the penalty arcs') outer radius
uniform vec2 penalty_area = vec2(5.5, 11.0);   // depth from the goal line, width
uniform vec2 goal_area = vec2(2.0, 5.0);
uniform float penalty_spot = 4.0;              // from the goal line
uniform float corner_r = 0.5;

// --- the grass: CC0 Grass005 (ambientCG), 2K on computers, 1K on phones ---
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D orh_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;   // AO, rough, height
uniform sampler2D noise_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform float tile_m = 1.3;            // the grass picture's size on the ground (m)
uniform float tile_b = 3.1;            // its second sampling, turned and larger, so no repeat lines up
uniform bool lite = false;             // phones: one sampling, no detail normal
// a linear multiplier on the picture's colour: a natural green, a little warm, not a saturated one (the light's bounce
// off the grass adds green of its own)
uniform vec3 grass_tint = vec3(0.58, 0.8, 1.12);
uniform float grass_gain = 1.0;
uniform float patches = 1.0;           // the large colour patches (a real pitch is never one green): seen from the stand

// --- mowing: the grass leans one way in a band and the other way in the next ---
uniform float stripe_w = 3.0;          // a band's width (m); the halfway line is on a band's edge
uniform bool check_pattern = false;    // bands both ways (a check pattern) instead of stripes
uniform float stripe_view = 0.05;      // brighter where the grass leans away from the camera, darker toward it
uniform float stripe_tone = 0.025;     // and a little the same from every side
uniform float stripe_rough = 0.08;     // the band that leans away is a little glossier
uniform float lean_tilt = 0.08;        // and its blades face the light a little differently

// --- wear: the goalmouths, the centre and the touchlines' outsides, where people run ---
uniform float wear = 1.0;
uniform vec3 soil : source_color = vec3(0.52, 0.45, 0.32);

// --- the chalk ---
uniform vec3 chalk : source_color = vec3(0.93, 0.94, 0.9);
uniform float chalk_soft = 0.012;      // the chalk's soft edge (m)

// --- day and evening (EveningCycle's m: 0 day, 1 evening) ---
uniform float evening = 0.0;
// on top of grass_tint in the evening (linear): the moonlight and the sky are blue then, and the grass went milky in
// it. With less blue of its own it keeps the green that it has by day, as a camera's white balance would.
uniform vec3 evening_tint = vec3(1.0, 1.0, 0.71);

const float TURF_PI = 3.14159265;
const float TURF_TURN = 0.61;          // the second sampling's turn (radians)

vec2 turf_rot(vec2 p, float a) {
	float c = cos(a);
	float s = sin(a);
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float turf_seg(vec2 p, vec2 a, vec2 b) {
	vec2 pa = p - a;
	vec2 ba = b - a;
	float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
	return length(pa - ba * h);
}

// How far p is from the middle of the nearest marking (m); 0 inside a spot. The markings are where the stadium's
// builder draws them (tools/build_stadium.gd): the lines' outer edges on the pitch's size, the areas measured from the
// goal line's inner edge, the arcs on the penalty spots outside the penalty areas, quarter circles in the corners.
float turf_marks(vec2 p) {
	float L = pitch_size.x * 0.5;
	float W = pitch_size.y * 0.5;
	float h = line_w * 0.5;
	vec2 q = abs(p);
	float d = turf_seg(q, vec2(0.0, W - h), vec2(L - h, W - h));                 // the touchlines
	d = min(d, turf_seg(q, vec2(L - h, 0.0), vec2(L - h, W - h)));              // the goal lines
	d = min(d, turf_seg(q, vec2(0.0, 0.0), vec2(0.0, W - line_w)));              // the halfway line
	d = min(d, abs(length(p) - (circle_r - h)));                                  // the centre circle
	d = min(d, max(length(p) - (0.15 - h), 0.0));                                 // the centre spot
	float inner = L - line_w;
	float pf = inner - penalty_area.x;
	float phw = penalty_area.y * 0.5;
	d = min(d, turf_seg(q, vec2(pf + h, phw - h), vec2(inner, phw - h)));        // the penalty areas
	d = min(d, turf_seg(q, vec2(pf + h, 0.0), vec2(pf + h, phw - h)));
	float gf = inner - goal_area.x;
	float ghw = goal_area.y * 0.5;
	d = min(d, turf_seg(q, vec2(gf + h, ghw - h), vec2(inner, ghw - h)));        // the goal areas
	d = min(d, turf_seg(q, vec2(gf + h, 0.0), vec2(gf + h, ghw - h)));
	vec2 spot = vec2(L - penalty_spot, 0.0);
	d = min(d, max(length(q - spot) - (0.12 - h), 0.0));                          // the penalty spots
	if (q.x < L - penalty_area.x) {
		d = min(d, abs(length(q - spot) - (circle_r - h)));                       // the arcs outside the areas
	}
	vec2 qc = q - vec2(L, W);
	if (qc.x <= 0.0 && qc.y <= 0.0) {
		d = min(d, abs(length(qc) - (corner_r - h)));                             // the corner arcs
	}
	return d;
}

// The part of a pixel `px` metres wide, `d` metres from a line's middle, that the line (2 * h wide) covers.
float turf_cover(float d, float h, float px) {
	float a = max(d - 0.5 * px, -h);
	float b = min(d + 0.5 * px, h);
	return clamp((b - a) / max(px, 1e-5), 0.0, 1.0);
}

// The way the grass leans (the pitch's frame; unit, softened across a band's edge) and the band's tone (-1 or 1,
// soft at the edges). Stripes: the mower runs across the pitch, so the grass leans toward one touchline or the other,
// band by band along the length. The check pattern is mown both ways: each square leans along a diagonal.
vec2 turf_lean(vec2 p, float px, out float tone) {
	float soft = max(0.05, px * 1.5) / max(stripe_w, 0.1);
	float sx = clamp(cos(TURF_PI * (p.x / stripe_w - 0.5)) / (TURF_PI * soft), -1.0, 1.0);
	if (check_pattern) {
		float sy = clamp(cos(TURF_PI * (p.y / stripe_w - 0.5)) / (TURF_PI * soft), -1.0, 1.0);
		// a cell's grass leans two ways at once; from the side the camera sees mostly one, so the cells also differ
		// in tone from every side: a clear chessboard, as on TV
		tone = -2.4 * sx * sy;
		return vec2(sy, sx) * 0.7071;
	}
	tone = -sx;
	return vec2(0.0, sx);
}

// How much the mowing shows from where the camera is: + where the grass leans away from it (lighter), - where it
// leans toward it (darker). `tc`: the way to the camera in the pitch's frame (x, y), over the distance, so it is
// short when the camera looks straight down (the stripes fade there, as on a real pitch).
float turf_look(vec2 lean, vec2 tc) {
	float graze = length(tc);
	// under the floodlights the stripes show a little more (the lit blades' sheen)
	return -dot(lean, tc / max(graze, 1e-4)) * smoothstep(0.05, 0.75, graze) * (1.0 + 0.5 * evening);
}

// Where the grass is worn (0 to 1): the goalmouths (most on the keeper's line), the penalty spots, the centre spot,
// and outside the touchlines where the linesmen run; broken up by noise, never a smooth blob.
float turf_wear(vec2 p, float n) {
	float L = pitch_size.x * 0.5;
	float W = pitch_size.y * 0.5;
	vec2 q = abs(p);
	float gx = L - q.x;
	float behind = smoothstep(-1.4, 0.0, gx);
	float mouth = exp(-(gx * gx) / 7.5 - (q.y * q.y) / 5.5) * 0.62;
	float keeper = exp(-((gx - 0.45) * (gx - 0.45)) / 0.55 - (q.y * q.y) / 2.2) * 0.9;
	vec2 ds = q - vec2(L - penalty_spot, 0.0);
	float spot = exp(-dot(ds, ds) / 0.3) * 0.55;
	// the centre: the spot, and the circle where the teams line up for the kick-off
	float r = length(p);
	float centre = max(exp(-dot(p, p) / 2.5) * 0.5, exp(-(r - circle_r) * (r - circle_r) / 0.5) * 0.22);
	// the touchlines' outsides, where the linesmen run, and a little along their insides (throw-ins, wingers)
	float t = q.y - W;
	float lines = (smoothstep(0.1, 0.45, t) * (1.0 - smoothstep(0.95, 1.4, t)) * 0.48
		+ exp(-(t + 0.9) * (t + 0.9) / 0.6) * 0.18) * (1.0 - smoothstep(L - 1.0, L + 0.5, q.x));
	float w = max(max(mouth, keeper) * behind, max(spot, max(centre, lines)));
	w *= smoothstep(0.12, 0.8, n * 0.95 + w * 0.55);
	return clamp(w * wear, 0.0, 1.0);
}

// The grass where it is not worn: two samplings (the second turned and larger; where its blades are taller it shows,
// and large noise decides the rest), the large patches, the grade. Returns the colour, with `orh` (AO, roughness,
// height) and `nrm` (the tangent normal's x and y in the pitch's frame).
vec3 turf_grass(vec2 p, vec4 na, vec4 nb, out vec3 orh, out vec2 nrm) {
	vec2 uv1 = p / tile_m;
	vec3 col = texture(albedo_tex, uv1).rgb;
	orh = texture(orh_tex, uv1).rgb;
	vec2 n1 = texture(normal_tex, uv1).xy * 2.0 - 1.0;
	// a GL normal's green points up the picture, which is -y in the pitch's frame
	nrm = vec2(n1.x, -n1.y);
	if (!lite) {
		vec2 uv2 = turf_rot(p, TURF_TURN) / tile_b + vec2(0.37, 0.71);
		vec3 o2 = texture(orh_tex, uv2).rgb;
		float pick = clamp((o2.b - orh.b) * 5.0 + (nb.g - 0.5) * 2.5 + 0.5, 0.0, 1.0);
		col = mix(col, texture(albedo_tex, uv2).rgb, pick);
		vec2 n2 = texture(normal_tex, uv2).xy * 2.0 - 1.0;
		nrm = mix(nrm, turf_rot(vec2(n2.x, -n2.y), -TURF_TURN), pick);
		orh = mix(orh, o2, pick);
	}
	float patch = na.r * 0.6 + nb.r * 0.4;
	col *= mix(1.0, mix(0.8, 1.15, smoothstep(0.15, 0.85, patch)) * mix(0.93, 1.07, na.b), patches);
	col = mix(col, col * vec3(1.14, 1.04, 0.74), smoothstep(0.52, 0.9, na.g) * 0.55 * patches);
	return col * grass_tint * grass_gain * mix(vec3(1.0), evening_tint, evening);
}
