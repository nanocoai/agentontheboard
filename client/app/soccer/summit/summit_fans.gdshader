// SPDX-License-Identifier: Apache-2.0
// A single instanced mesh per terrace. The three vertex colour channels mark
// helmet, sleeve and visor. Instance data stores phase, allegiance and outfit.
shader_type spatial;
render_mode cull_back;

uniform vec3 home : source_color = vec3(0.92, 0.2, 0.32);
uniform vec3 away : source_color = vec3(0.11, 0.59, 0.99);
uniform float evening;
uniform float cheer;
uniform float side;
uniform float motion = 1.0;
varying vec3 local;
varying float visor;
varying float pulse;
varying float sleeves;
varying float band;
varying vec3 silk;

void vertex() {
	float phase = INSTANCE_CUSTOM.x * 6.283185;
	float group = INSTANCE_CUSTOM.y;
	float kit = INSTANCE_CUSTOM.z;
	float clock = TIME * motion;
	float sing = mix(1.0, 0.12, abs(group - side)) * cheer;
	float wave = max(0.0, sin(clock * 1.5 - (MODEL_MATRIX[3].x + MODEL_MATRIX[3].z) * 0.46));
	float sync = wave * wave * wave * wave * mix(0.64, 1.0, kit);
	float lift = abs(sin(clock * 6.5 + phase));
	vec3 jersey = mix(home, away, group);
	silk = jersey;
	jersey = mix(jersey * 0.65, jersey * 1.12, fract(kit * 5.11));
	jersey = mix(jersey, vec3(0.045, 0.079, 0.13), step(0.56, kit));
	jersey = mix(jersey, vec3(0.83, 0.84, 0.83), step(0.84, kit));
	vec3 head = mix(vec3(0.87, 0.918, 0.975), vec3(0.052, 0.106, 0.207), step(0.66, INSTANCE_CUSTOM.w));
	head = mix(head, mix(silk, vec3(0.51, 0.66, 0.71), 0.12),
		step(0.33, INSTANCE_CUSTOM.w) * step(INSTANCE_CUSTOM.w, 0.51));
	local = VERTEX;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	// GLES may lose colour tags on a MultiMesh. Recover them from the
	// depths of the separate parts in build_summit._fan().
	float depth = abs(VERTEX.z);
	float sleeve = 1.0 - step(0.09, depth);
	float display = step(0.1545, VERTEX.z);
	COLOR.rgb = vec3(step(0.14, depth) - display, sleeve, display);
#endif
	visor = COLOR.b;
	sleeves = COLOR.g;
	band = 1.0 - max(max(COLOR.g, COLOR.r), COLOR.b);
	if (COLOR.r > 0.5) {
		// Round the front of the shell and soften the bevel under floodlights.
		vec3 radial = normalize(VERTEX - vec3(0, 0.885, 0));
		NORMAL = normalize(mix(NORMAL, radial, 0.85));
		VERTEX.x *= 1.01 - 0.06 * step(0.0, -VERTEX.z);
	}
	if (band > 0.5) {
		VERTEX.x *= mix(0.82, 1.0, smoothstep(0.3, 0.66, VERTEX.y));
	}

	if (COLOR.g > 0.5) {
		float raise = clamp(sing + sync * 0.53 + step(0.91, INSTANCE_CUSTOM.w) * 0.85, 0.0, 1.0) * motion;
		float a = -(0.4 + 2.21 * raise + 0.34 * sin(clock * 3.4 + phase)) * motion;
		VERTEX.x += sign(VERTEX.x) * max(0.0, 0.68 - VERTEX.y) * (0.055 + 0.19 * raise);
		vec2 r = VERTEX.yz - vec2(0.68, 0.0);
		VERTEX.yz = vec2(0.68, 0.0) + mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * r;
	}
	VERTEX.y += motion * (0.024 * sin(clock * 1.4 + phase) + sing * (0.15 + 0.21 * lift) + 0.095 * sync);
	VERTEX.x += motion * 0.025 * sin(clock * 2.1 + phase) * VERTEX.y;
	COLOR.rgb = mix(jersey, head, COLOR.r);
	pulse = smoothstep(0.996, 1.0, sin(clock * 0.94 + phase)) * step(0.934, INSTANCE_CUSTOM.w) * motion;
}

void fragment() {
	float aa = min(0.029, 0.433 * length(fwidth(local.xy)));
	float eyes = 1.0 - smoothstep(0.017 - aa, 0.025 + aa, length(vec2(abs(local.x) - 0.062, (local.y - 0.881) * 0.61)));
	float grin = 1.0 - smoothstep(0.008, 0.013 + aa,
		length(vec2(max(0.0, abs(local.x) - 0.017), local.y - 0.837)));
	eyes = max(eyes, grin * 0.55);
	vec3 face = mix(vec3(0.005, 0.021, 0.044), vec3(0.51, 0.928, 1.0), eyes);
	float scarf = band * smoothstep(0.571, 0.596, local.y);
	vec3 stripes = mix(silk, vec3(0.9, 0.918, 1.0), step(0.622, local.y));
	vec3 cloth = mix(COLOR.rgb, stripes, scarf);
	cloth = mix(cloth, vec3(0.68, 0.77, 0.85), sleeves * (1.0 - step(0.453, local.y)));
	ALBEDO = mix(cloth, face, visor);
	EMISSION = cloth * (0.037 + 0.062 * evening) + visor * (face * 0.45 + vec3(1.2, 1.55, 2.6) * pulse);
	ROUGHNESS = 0.58;
	SPECULAR = 0.23;
}
