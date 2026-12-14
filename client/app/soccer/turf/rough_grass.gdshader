// SPDX-License-Identifier: Apache-2.0
// The grass round the pitch and the land beyond it (docs/pitch-turf.md, "The grass round the pitch"): not the pitch's
// mown green but longer, rougher grass, darker and less even. The pitch's CC0 grass at a larger size (longer blades)
// under the ground's own colour per vertex (its patches, and the fields far out), with deeper shade between the blades,
// tussocks, clover with its white flowers, dry patches, and paths worn where people walk (`wear_tex`, drawn from the
// layout's walking graph by RoughGrass). Its last metre or so before the pitch's turf turns toward the turf's own green,
// so there is no step where they meet. In the evening the grass keeps a little of its green (so it reads as dark
// grass, not black) and the club's lamps throw warm pools on it (`pools`, the layout's lights of type pool). RoughGrass
// puts it on the ground's faces with the material `grass_rough` and follows the evening.
shader_type spatial;
render_mode cull_back;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D orh_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;   // AO, rough, height
uniform sampler2D noise_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
// where people walk (R, 0 to 1) over `wear_rect`: x, z of its corner and 1 / its size in x and z (m)
uniform sampler2D wear_tex : hint_default_black, filter_linear_mipmap, repeat_disable;
uniform vec4 wear_rect = vec4(-35.0, -33.5, 0.012987, 0.016393);
uniform bool lite = false;              // phones: one sampling, no clover flowers
uniform float tile_m = 1.9;             // the grass picture's size on the ground (m): longer blades than the pitch's 1.3
uniform float tile_b = 4.3;             // its second sampling, turned, so no repeat lines up
// the ground's colour per vertex at the brightness the ground's own grain gives it, graded: a little less saturated
// and warmer, and darker than the pitch
uniform float grain = 0.78;
uniform float desaturate = 0.2;
uniform vec3 grey_tint = vec3(1.1, 1.0, 0.78);
uniform float gain = 1.3;
uniform float shade = 0.45;             // the shade between the blades (the picture's height): long grass is deep
uniform float tussocks = 1.0;           // darker, lusher clumps a metre or two across
uniform float clover = 1.0;             // patches of clover: cooler, lighter, flatter, white flowers close up
uniform float dry = 1.0;                // straw-coloured patches
uniform vec3 straw : source_color = vec3(0.62, 0.55, 0.34);
uniform vec3 soil : source_color = vec3(0.55, 0.47, 0.36);
uniform float wear = 1.0;
uniform float normal_depth = 0.85;
// where the turf ends (the run-off's outer edge): the pitch's centre (x, z) and its turn about +Y (cos, sin) in
// `turf_frame`, half the turf's length and width (the lines and the run-off) in `turf_half` (0: no turf, no blend).
// Within `edge_blend` metres of it the grass turns toward the turf's grade of the same picture (`turf_tint`: the
// turf's grass_tint times its grass_gain, pitch_turf.gdshaderinc; in the evening times `turf_evening`, its
// evening_tint), most at the edge.
uniform vec4 turf_frame = vec4(0.0, 0.0, 1.0, 0.0);
uniform vec2 turf_half = vec2(0.0);
uniform vec3 turf_tint = vec3(0.58, 0.8, 1.12);
uniform vec3 turf_evening = vec3(1.0, 1.0, 0.71);
uniform float edge_blend = 1.25;
uniform float edge_mix = 0.85;
// the evening (EveningCycle's m: 0 day, 1 evening): the grass's own colour, greyer and cooler as by moonlight
// (`night_grey`, `night_tint`), lifted by `night_lift` (as if lit that much); and a warm pool round each lamp: x, z,
// reach (m) and strength (the light it adds at the lamp's foot, fading to none at its reach); unused ones have no
// strength
uniform float evening = 0.0;
uniform float night_lift = 0.16;
uniform float night_grey = 0.5;
uniform vec3 night_tint = vec3(0.82, 0.96, 1.3);
uniform vec4 pools[8];
uniform vec3 pool_colour : source_color = vec3(1.0, 0.8, 0.56);
uniform float pool_grey = 0.35;

varying vec3 v_world;

const float TURN = 0.73;
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);

vec2 rot(vec2 p, float a) {
	float c = cos(a);
	float s = sin(a);
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec3 to_linear(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void vertex() {
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	// the ground's colours are sRGB: made linear as the standard material does with them (vertex_color_is_srgb), so
	// the grass keeps the ground's colours in every renderer
	if (!OUTPUT_IS_SRGB) {
		COLOR.rgb = to_linear(COLOR.rgb);
	}
}

void fragment() {
	vec2 p = v_world.xz;
	float px = max(length(fwidth(p)), 1e-5);   // metres a pixel covers here
	vec4 na = texture(noise_tex, p / 47.0 + vec2(0.13, 0.41));
	vec4 nb = texture(noise_tex, p / 11.0 + vec2(0.71, 0.29));
	vec4 nc = texture(noise_tex, p / 2.6 + vec2(0.37, 0.83));

	// the grass: the CC0 picture's own variation (its blades, light and dark, a few yellow) over the ground's colour
	vec2 uv1 = p / tile_m;
	vec3 g = texture(albedo_tex, uv1).rgb;
	vec3 orh = texture(orh_tex, uv1).rgb;
	vec2 n1 = texture(normal_tex, uv1).xy * 2.0 - 1.0;
	vec2 nrm = vec2(n1.x, -n1.y);
	if (!lite) {
		vec2 uv2 = rot(p, TURN) / tile_b + vec2(0.29, 0.53);
		vec3 o2 = texture(orh_tex, uv2).rgb;
		float pick = clamp((o2.b - orh.b) * 5.0 + (nb.g - 0.5) * 2.5 + 0.5, 0.0, 1.0);
		g = mix(g, texture(albedo_tex, uv2).rgb, pick);
		vec2 n2 = texture(normal_tex, uv2).xy * 2.0 - 1.0;
		nrm = mix(nrm, rot(vec2(n2.x, -n2.y), -TURN), pick);
		orh = mix(orh, o2, pick);
	}
	// the picture's own variation round its average (its smallest mip, in the renderer's colour space): the blades'
	// light and dark in full, their hue (a few yellow, a few blue-green) in part
	vec3 mean = max(textureLod(albedo_tex, vec2(0.5), 12.0).rgb, vec3(0.004));
	float lm = dot(mean, LUM);
	float lg = dot(g, LUM);
	vec3 hue = clamp((g / max(lg, 0.002)) / (mean / lm), vec3(0.4), vec3(1.8));
	vec3 detail = clamp(lg / lm, 0.15, 2.4) * mix(vec3(1.0), hue, 0.4);
	vec3 base = COLOR.rgb * grain;
	vec3 grey = vec3(dot(base, LUM)) * grey_tint;
	base = mix(base, grey, desaturate) * gain;
	vec3 col = base * detail;
	col *= 1.0 + shade * (smoothstep(0.15, 0.85, orh.b) - 0.55);

	// tussocks: darker and lusher clumps; and larger lighter, drier areas
	float tuft = smoothstep(0.5, 0.82, nc.r * 0.7 + nb.r * 0.3) * tussocks;
	col *= mix(1.0, 0.78, tuft);
	col = mix(col, col * vec3(0.86, 1.04, 0.9), tuft);
	col *= mix(0.9, 1.12, na.r);

	// clover: patches of cooler, lighter and flatter leaves, white flowers in them close up
	float cl = smoothstep(0.57, 0.76, nb.b * 0.75 + nc.g * 0.25) * clover * (1.0 - tuft * 0.5);
	col = mix(col, col * vec3(0.86, 1.1, 1.25) + vec3(0.004, 0.012, 0.004), cl * 0.75);
	nrm *= 1.0 - 0.45 * cl;
	if (!lite && cl > 0.01 && px < 0.04) {
		vec2 cell = floor(p / 0.11);
		vec2 c = (cell + 0.25 + 0.5 * vec2(hash(cell), hash(cell + 17.3))) * 0.11;
		float on = step(0.55, hash(cell + 41.7)) * cl;
		float f = 1.0 - smoothstep(0.012, 0.012 + px, length(p - c));
		col = mix(col, vec3(0.62, 0.62, 0.56), f * on * (1.0 - smoothstep(0.02, 0.04, px)));
	}

	// dry patches: straw among the green, broken up
	float d = smoothstep(0.58, 0.8, na.g * 0.8 + nc.b * 0.2) * dry;
	vec3 straw_l = straw;
	col = mix(col, straw_l * mix(0.32, 0.5, detail.r * 0.5) * mix(0.8, 1.1, orh.b), d * 0.55);

	// the last metre or so before the turf: toward the turf's own green (the same picture, the turf's grade), broken
	// up a little, so the grass does not change in a step at the run-off's edge
	if (turf_half.x > 0.0) {
		vec2 dq = p - turf_frame.xy;
		vec2 q = vec2(turf_frame.z * dq.x - turf_frame.w * dq.y, turf_frame.w * dq.x + turf_frame.z * dq.y);
		float out_m = length(max(abs(q) - turf_half, vec2(0.0))) + (nb.a - 0.5) * 0.35;
		vec3 own = g * turf_tint * mix(vec3(1.0), turf_evening, evening);
		col = mix(col, own, (1.0 - smoothstep(0.0, edge_blend, out_m)) * edge_mix);
	}

	// worn where people walk: the grass flattened (lighter, yellower), the soil showing in the middle of a path;
	// broken up at three sizes so no path or spot has a clean edge
	vec2 wuv = (p - wear_rect.xy) * wear_rect.zw;
	float w = texture(wear_tex, wuv).r * wear;
	float brk = nb.a * 0.45 + nc.a * 0.35;
	if (!lite) {
		brk += (texture(noise_tex, p / 0.9 + vec2(0.11, 0.67)).r - 0.5) * 0.4;
	}
	w = clamp(w * mix(0.3, 1.45, clamp(brk, 0.0, 1.0)), 0.0, 1.0);
	vec3 soil_l = soil * mix(0.8, 1.12, nc.a);
	col = mix(col, col * vec3(1.22, 1.1, 0.72) + straw_l * 0.035, smoothstep(0.08, 0.6, w));
	float bare = smoothstep(0.62, 0.95, w - orh.b * 0.3 + 0.1);
	col = mix(col, soil_l * mix(0.8, 1.1, orh.r), bare);
	nrm *= 1.0 - 0.65 * max(bare, w * 0.5);

	// the blades' normal on the ground's own slope (the land's hills): x along the world's +X, y along +Z
	vec3 n_geo = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec3 t = normalize(vec3(1.0, 0.0, 0.0) - n_geo * n_geo.x);
	vec3 b = cross(t, n_geo);
	vec3 n_w = normalize(n_geo + (t * nrm.x + b * nrm.y) * normal_depth);
	NORMAL = normalize((VIEW_MATRIX * vec4(n_w, 0.0)).xyz);
	ALBEDO = col;
	if (evening > 0.001) {
		vec3 pool = vec3(0.0);
		for (int i = 0; i < 8; i++) {
			float f = clamp(1.0 - dot(p - pools[i].xy, p - pools[i].xy) / max(pools[i].z * pools[i].z, 0.01), 0.0, 1.0);
			pool += pool_colour * (pools[i].w * f * f);
		}
		// moonlight greys and cools the grass; the lamps' warm light makes it olive rather than greener
		vec3 grey = vec3(dot(col, LUM));
		EMISSION = (mix(col, grey, night_grey) * night_tint * night_lift + mix(col, grey, pool_grey) * pool) * evening;
	}
	ROUGHNESS = mix(0.92, 0.98, bare);
	SPECULAR = 0.28;
	AO = mix(1.0, orh.r, 0.15);
	AO_LIGHT_AFFECT = 0.25;
}
