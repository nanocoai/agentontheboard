// SPDX-License-Identifier: Apache-2.0
shader_type spatial;
render_mode unshaded, cull_back;

// RG carries wave slopes, B the fine texture of foam. Mipmaps keep the distance calm.
uniform sampler2D ripple : repeat_enable, filter_linear_mipmap;
uniform vec4 pier; // centre and half-widths of the stone quay, in metres
uniform float evening = 0.0;
uniform float speed = 1.0;
varying vec2 sea;

void vertex() {
	sea = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}

void fragment() {
	float t = TIME * speed;
	vec3 a = texture(ripple, sea * vec2(0.029, 0.059) + t * vec2(0.0028, -0.006)).rgb;
	vec3 b = texture(ripple, sea * vec2(0.058, 0.144) + t * vec2(-0.004, -0.012)).rgb;
	vec3 c = texture(ripple, sea * vec2(0.012, 0.021) + 0.02 * a.xy).rgb;
	vec2 slope = a.xy + 0.58 * b.xy - 0.79;
	vec2 q = abs(sea - pier.xy) - pier.zw + 1.2;
	float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - 1.2;
	float depth = max(d, 0.0) + c.b * 6.0 + 0.6 * a.b;

	// Pale water over sand and a band of turquoise before the open sea.
	vec3 shallow = mix(vec3(0.025, 0.86, 0.73), vec3(0.01, 0.16, 0.22), evening);
	vec3 bay = mix(vec3(0.002, 0.37, 0.54), vec3(0.006, 0.048, 0.14), evening);
	vec3 deep = mix(vec3(0.012, 0.16, 0.37), vec3(0.012, 0.018, 0.085), evening);
	vec3 water = mix(shallow, bay, smoothstep(0.0, 15.0, depth));
	water = mix(water, deep, smoothstep(13.0, 44.0, depth));
	water *= 0.93 + (0.6 - a.b) * 0.21 + slope.y * 0.36;

	// Reflections stretch into horizontal broken streaks as the eye drops.
	vec3 eye = mat3(INV_VIEW_MATRIX) * VIEW;
	float horizon = 1.0 - clamp(eye.y * 1.9 + slope.y * 0.28, 0.0, 1.0);
	float glint = 1.0 - smoothstep(0.01, 0.55, abs(eye.x - 0.23 + slope.x * 0.12));
	vec3 sky = mix(vec3(0.57, 0.86, 1.06), vec3(0.25, 0.17, 0.39), evening);
	water = mix(water, sky, horizon * horizon * 0.9);
	float chop = smoothstep(0.19, 0.31, slope.y + b.b * 0.2 - 0.1);
	water += sky * chop * 0.48;
	float stars = smoothstep(0.38, 0.54, slope.y + b.b * 0.25 - 0.08);
	vec3 sun = mix(vec3(2.9, 2.65, 2.1), vec3(1.7, 0.58, 0.26), evening);
	water += stars * (0.12 + 1.35 * glint * glint) * sun;

	// A broken line of wash tucked into the shadow of the quay wall.
	water *= 0.46 + 0.54 * smoothstep(0.0, 2.2, d + 0.35 * a.b);
	float foam = (1.0 - smoothstep(0.01, 0.57, d + b.b * 0.4 - a.b * 0.52));
	water += sky * foam * smoothstep(0.19, 0.87, b.b) * 0.92;
	ALBEDO = OUTPUT_IS_SRGB ? pow(max(water, vec3(0.0)), vec3(0.4545)) : water;
}
