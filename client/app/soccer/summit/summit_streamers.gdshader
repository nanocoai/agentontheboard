// SPDX-License-Identifier: Apache-2.0
// Two jets of ribbon confetti behind a goal. Position is an analytic ballistic
// arc with air drag. The same kick gives exactly the same shot in slow motion.
shader_type spatial;
render_mode cull_disabled, unshaded;

uniform float elapsed;
uniform vec3 paint : source_color;

void vertex() {
	float n = INSTANCE_CUSTOM.x;
	float w = INSTANCE_CUSTOM.y;
	float d = INSTANCE_CUSTOM.z;
	float s = sign(INSTANCE_CUSTOM.w - 0.5);
	float age = elapsed - n * 0.56;
	float t = max(age, 0.0);
	float phase = (n + w) * 6.283;
	float speed = 8.4 + w * 7.3;
	float drag = 0.69 * (1.0 - exp(-t * 1.45));
	float height = 0.39 + (speed + 4.55) * drag - 4.55 * t;
	float size = smoothstep(0.0, 0.061, t) * smoothstep(0.42, 0.73, height);
	vec3 center = vec3(0.1 + d * drag, height, s * (2.23 + 6.4 * drag * n));
	center.xz += vec2(cos(t * 4.0 + phase), sin(t * 3.1 + phase)) * t * 0.33;
	float a = t * (4.0 + 5.6 * d) + phase;
	float b = t * (5.82 + 3.46 * n) + phase * 2.0;
	vec3 right = vec3(cos(a), sin(a), 0.0);
	vec3 up = vec3(-sin(a) * cos(b), cos(a) * cos(b), sin(b));
	VERTEX = center + (VERTEX.x * right + VERTEX.y * up) * size * (0.62 + 0.76 * d);
	vec3 tone = mix(paint, vec3(1.0, 0.552, 0.077), step(0.44, d));
	tone = mix(tone, vec3(0.67, 0.989, 1.0), step(0.82, d));
	COLOR.rgb = tone * (0.72 + 1.45 * abs(cos(b)));
}

void fragment() {
	ALBEDO = OUTPUT_IS_SRGB ? sqrt(COLOR.rgb) : COLOR.rgb;
}
