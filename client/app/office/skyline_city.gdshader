shader_type spatial;
render_mode unshaded, fog_disabled, cull_back;
// A single draw for the district beyond the windows. Window cells and architectural details
// are in world metres. Vertex red identifies the facade or rooftop material, green and blue
// identify the glass tint and seed for that tower. No per-window mesh or per-frame texture.
uniform float evening : hint_range(0.0, 1.0);
varying vec3 city;
varying vec3 normal;

float lottery(vec2 coord) {
	vec3 p = fract(coord.xyx * vec3(.1031, .1030, .0973));
	p += dot(p, p.yzx + 33.33);
	return fract((p.x + p.y) * p.z);
}

void vertex() {
	city = VERTEX;
	normal = NORMAL;
}

void fragment() {
	// Towers behind the room have a pearly haze. Beside the windows the facades are sharper.
	float radius = length(city.xz);
	float depth = smoothstep(-37.0, 7.0, city.y);
	float distance_haze = smoothstep(8.0, 75.0, radius);
	float haze = 0.045 + 0.67 * distance_haze + 0.145 * (1.0 - depth);
	float sun = clamp(dot(normal, vec3(-.77, .42, .47)), 0.0, 1.0);
	vec3 amber = vec3(1.44, .85, .39);
	vec3 sky = mix(vec3(.22, .49, .72), vec3(.96, .70, .47), sun);
	vec3 horizon = mix(vec3(.37, .64, .85), vec3(1.1, .81, .54), smoothstep(.35, 1.0, -city.x / (radius + 1.0)));
	vec3 dusk = vec3(.022, .06, .169);
	float shade = .13 + .48 * depth;
	float material_key = COLOR.r;
	float tint = COLOR.g;
	float seed = COLOR.b;
	vec3 day = vec3(0.0);
	vec3 night = vec3(0.0);
	if (material_key > .925) {
		day = mix(vec3(.62, .54, .33), vec3(.62, .12, .07), tint);
		night = mix(vec3(2.0, 1.13, .35), vec3(2.4, .078, .057), tint);
	} else if (normal.y > .7 || material_key > .714) {
		float roof = (material_key > .813 ? .35 : .54) + tint * .21;
		day = mix(vec3(.43, .49, .53), vec3(1.09, .90, .64), sun) * shade * roof;
		night = vec3(.042, .071, .11) * shade * roof;
	} else {
		// Limestone piers, continuous steel ribbons and tinted glass curtain walls.
		bool stone = material_key > .555 || (material_key > .31 && material_key < .426);
		bool strip = material_key > .155 && material_key < .31;
		vec2 scale = vec2(2.47 + seed * 1.7, 2.04 + tint * .54);
		vec2 cells = UV * scale;
		vec2 cell = floor(cells);
		vec2 edge = abs(fract(cells) - .5);
		vec2 aa = clamp(fwidth(cells) * .54, vec2(.012), vec2(.33));
		vec2 aperture = stone ? vec2(.312, .327) : (strip ? vec2(.484, .311) : vec2(.419, .414));
		vec2 open = vec2(1.) - smoothstep(aperture - aa, aperture + aa, edge);
		float glass = open.x * open.y;
		float r = lottery(cell + seed * 73.71);
		float row = lottery(vec2(cell.y, seed * 10.0));
		float group = lottery(floor(cell / vec2(4, 1)) + tint * 51.0);
		float ripple = sin((UV.x + city.y * .27) * .56 + seed * 24.6) * .15 + .89;
		vec3 sandstone = mix(vec3(.59, .38, .265), vec3(.91, .82, .69), tint);
		vec3 steel = mix(vec3(.065, .19, .317), vec3(.31, .471, .56), tint);
		vec3 cladding = (stone ? sandstone : steel) * (.64 + .76 * sun);
		vec3 reflection = mix(steel, sky, ripple * (.28 + .38 * depth));
		reflection *= (stone ? .35 : .82) * (r * .26 + .49 + .22 * row);
		float glint = smoothstep(.89, 1.0, sun * ripple + abs(seed - .57) * .8);
		day = mix(cladding, reflection + amber * glint * .55, glass) * shade;
		night = mix(cladding, reflection * .56, glass) * vec3(.061, .129, .235) * shade;
		float light = smoothstep(.697, .759, r * .36 + group * .54 + row * .25);
		vec3 bulb = mix(amber, vec3(.47, .9, 1.51), step(.77, row));
		night += bulb * (r * .42 + .064) * glass * light;
		day += vec3(.20, .08, .021) * light * glass * seed;
	}
	vec3 rgb = mix(mix(day, horizon, haze), mix(night, dusk, haze), evening);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	rgb = pow(max(rgb, vec3(0.0)), vec3(.454545));
#endif
	ALBEDO = rgb;
}
