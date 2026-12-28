// SPDX-License-Identifier: Apache-2.0
// Local coordinates are metres. The paint and its feathered edges stay on the
// grass, so there is no second layer to shimmer as the camera follows the ball.
shader_type spatial;
render_mode ambient_light_disabled, specular_disabled;

uniform sampler2D fibres : repeat_enable, filter_linear_mipmap;
uniform vec3 deep : source_color;
uniform vec3 bright : source_color;
uniform vec3 chalk : source_color = vec3(0.98, 1.0, 0.96);
uniform bool summit;
uniform bool shadows;

float markings(vec2 p, float boundary) {
	float ring = length(p);
	float spot = length(p - vec2(15.5, 0.0));
	float line = min(p.x, abs(ring - 3.8));
	line = min(line, abs(max(14.4 - p.x, p.y - 7.2)));
	line = min(line, abs(max(18.6 - p.x, p.y - 4.45)));
	line = min(line, max(abs(spot - 3.25), p.x - 14.4));
	line = min(line, abs(length(p - vec2(21.0, 13.0)) - 0.94));
	line = min(line, min(ring, spot) - 0.12);
	return min(abs(boundary), max(boundary, line));
}

void fragment() {
	vec2 q = UV;
	vec2 p = abs(q);
	vec2 edge = p - vec2(21.0, 13.0);
	float border = max(edge.x, edge.y);
	float aa = max(0.006, 0.58 * max(fwidth(q.x), fwidth(q.y)));
	float grain = texture(fibres, q * vec2(.089, .125)).r - .5;
	float tufts = texture(fibres, q.yx * vec2(.024, .031)).r - .5;
	float patches = texture(fibres, q * .006 + .32).r - .5;

	// Opposite cuts every three metres, with a much fainter cross cut.
	vec2 band = abs(fract((q + vec2(1.5, 1.625)) / vec2(6.0, 6.5)) - .5);
	vec2 cut = smoothstep(vec2(.245), vec2(.255), band);
	float stripe = .26 + .36 * cut.x + .068 * cut.y;
	vec3 grass = mix(deep, bright, stripe + .14 * patches);
	float outside = smoothstep(.06, .16, border);
	grass *= 1.0 - outside * .18;
	grass *= 1.0 + grain * .31 + tufts * .115 + patches * .08;
	// A little dry grass where the keepers turn.
	vec2 near_goal = (p - vec2(20.3, 0.0)) * vec2(.53, .29);
	float wear = max(.0, 1.0 - dot(near_goal, near_goal) + .27 * tufts);
	grass += wear * vec3(.047, .016, .001);

	float d = markings(p, border);
	float paint = 1.0 - smoothstep(.073 - aa, .073 + aa, d + grain * .016);
	vec3 turf = mix(grass, chalk * (.948 + grain * .09), paint);

	// Soft key across the park by day. At the summit, the four pools of
	// stadium light pick up a cooler edge and leave a rich green mid-field.
	if (summit) {
		vec2 pool = (p - vec2(13.5, 9.0)) * vec2(.094, .115);
		float light = max(0.0, 1.0 - dot(pool, pool) * .65);
		vec3 tint = vec3(.71, .78, .91) + light * light * vec3(.28, .34, .34);
		turf *= mix(OUTPUT_IS_SRGB ? tint : tint * tint, vec3(.96), paint);
		turf += smoothstep(-3.2, .5, border) * vec3(.008, .016, .049);
	} else {
		float sun = clamp(.48 + .016 * q.x - .021 * q.y, 0.0, 1.0);
		turf *= mix(vec3(.72, .86, 1.04), vec3(1.16, 1.04, .81), sun);
		// Dappled light along the two edges shaded by the park's trees.
		vec2 shade = max(vec2(-q.x - 16.8, q.y - 10.1), vec2(0.0));
		float canopy = max(shade.x * .21, shade.y * .28) + patches * .67 + tufts * .32;
		turf *= mix(vec3(1.0), vec3(.61, .75, .88), smoothstep(.32, .9, canopy) * (1.0 - paint * .67));
	}
	float contact = smoothstep(.45, 2.1, max(edge.x - .8, edge.y));
	turf *= 1.0 - .51 * contact;
	// The full colour is baked into the surface on phones, including those
	// that force vertex lighting and skip the per-pixel light function.
	float cast = shadows ? (OUTPUT_IS_SRGB ? .68 : .90) : 0.0;
	EMISSION = turf * (1.0 - cast);
	ALBEDO = turf * cast;
}

// The coloured pools and sky bounce above already light the grass. Take
// only the player shadows from the one directional light. In particular,
// GLES evaluates the key in a different colour space from Mobile/Forward+.
void light() {
	DIFFUSE_LIGHT = vec3(ATTENUATION);
}
